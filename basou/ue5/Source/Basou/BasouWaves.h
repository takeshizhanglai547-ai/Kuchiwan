#pragma once

// 海の波と川の流れの計算。Unreal の型を一切使わない素のC++なので、tests/test_waves.py がこれだけを組み立てて、
// Web版の計算（src/world/hydro.js）と多数の点・時刻で突き合わせられる。式・定数・位相の並びは hydro.js のまま。
// 水の材質（Content/Python の Custom ノード）も同じ式を持つ。片方だけを直すと、見えている水面と体が浮く高さがずれる。
//
// 座標はデータのまま: メートル、+X=東、+Z=南、+Y=上。流速は m/s、時刻は秒。
// 読み込みと SetTime のほかは、すべて中身を書き換えない問い合わせ。

#include <cmath>
#include <cstddef>
#include <cstdint>
#include <cstdlib>
#include <cstring>

namespace BasouWaves
{
	constexpr double Tau = 6.283185307179586;

	/** うねり3つ: 周期(秒)と振幅(m) */
	constexpr int SwellNum = 3;
	constexpr double SwellPeriod[SwellNum] = { 7.8, 5.9, 4.3 };
	constexpr double SwellAmp[SwellNum] = { 0.27, 0.12, 0.075 };
	/** 風波4つ: 向き(ラジアン。0=+X)・波長(m)・振幅(m) */
	constexpr int ChopNum = 4;
	constexpr double ChopDir[ChopNum] = { -1.35, -1.95, -0.72, -2.5 };
	constexpr double ChopLength[ChopNum] = { 9.5, 5.9, 3.9, 2.6 };
	constexpr double ChopAmp[ChopNum] = { 0.050, 0.034, 0.021, 0.012 };
	/** 位相の並び: うねり3つ・群・風波4つ */
	constexpr int PhaseNum = SwellNum + 1 + ChopNum;

	inline double Clamp(double V, double Lo, double Hi) { return V < Lo ? Lo : V > Hi ? Hi : V; }
	inline double Smaller(double A, double B) { return A < B ? A : B; }
	inline double Larger(double A, double B) { return A > B ? A : B; }
	inline double Smooth(double A, double B, double X) { const double T = Clamp((X - A) / (B - A), 0.0, 1.0); return T * T * (3.0 - 2.0 * T); }

	/** 上の定数から出る、波数と角速度 */
	struct FWaveTable
	{
		double S[SwellNum];
		double Group;
		double Kx[ChopNum];
		double Kz[ChopNum];
		double W[ChopNum];

		FWaveTable()
		{
			for (int I = 0; I < SwellNum; ++I) { S[I] = Tau / SwellPeriod[I]; }
			Group = S[0] / 3.3;
			for (int I = 0; I < ChopNum; ++I)
			{
				Kx[I] = std::cos(ChopDir[I]) * Tau / ChopLength[I];
				Kz[I] = std::sin(ChopDir[I]) * Tau / ChopLength[I];
				W[I] = std::sqrt(9.81 * Tau / ChopLength[I]);
			}
		}

		/** 時刻 → 位相8つ（0..2π に畳む。長く遊んでも細かさが落ちない） */
		void Phases(double Time, double* Out) const
		{
			for (int I = 0; I < SwellNum; ++I) { Out[I] = std::fmod(S[I] * Time, Tau); }
			Out[SwellNum] = std::fmod(Group * Time, Tau);
			for (int I = 0; I < ChopNum; ++I) { Out[SwellNum + 1 + I] = std::fmod(W[I] * Time, Tau); }
		}
	};

	/** 大きさの決まった入れ物。写しは作れない */
	template <typename T>
	class TBuffer
	{
	public:
		TBuffer() = default;
		TBuffer(const TBuffer&) = delete;
		TBuffer& operator=(const TBuffer&) = delete;
		~TBuffer() { delete[] Ptr; }

		void Resize(int InNum)
		{
			delete[] Ptr;
			Ptr = InNum > 0 ? new T[static_cast<size_t>(InNum)]() : nullptr;
			Count = Capacity = InNum > 0 ? InNum : 0;
		}
		void Add(const T& V)
		{
			if (Count == Capacity)
			{
				const int Next = Capacity > 0 ? Capacity * 2 : 8;
				T* Grown = new T[static_cast<size_t>(Next)]();
				for (int I = 0; I < Count; ++I) { Grown[I] = Ptr[I]; }
				delete[] Ptr;
				Ptr = Grown;
				Capacity = Next;
			}
			Ptr[Count++] = V;
		}
		int Num() const { return Count; }
		T& operator[](int I) { return Ptr[I]; }
		const T& operator[](int I) const { return Ptr[I]; }
		const T* begin() const { return Ptr; }
		const T* end() const { return Ptr + Count; }

	private:
		T* Ptr = nullptr;
		int Count = 0;
		int Capacity = 0;
	};

	/** 地面の高さの升目。割り方は Web版 geom.js の HeightGrid と同じ（升目を u+v=1 の斜めで2つに割る） */
	class FHeight
	{
	public:
		/** 16bit の整数（下の桁が先）で並んだ高さを、最低〜最高に引き伸ばして読む */
		bool Load(const uint8_t* Bytes, size_t Size, int InNum, double InCell, double Min, double Max)
		{
			N = 0;
			if (InNum < 2 || InCell <= 0.0 || Size < static_cast<size_t>(InNum) * static_cast<size_t>(InNum) * 2) { return false; }
			H.Resize(InNum * InNum);
			const double K = (Max - Min) / 65535.0;
			for (int I = 0; I < InNum * InNum; ++I)
			{
				const int V = Bytes[static_cast<size_t>(I) * 2] | (Bytes[static_cast<size_t>(I) * 2 + 1] << 8);
				H[I] = static_cast<float>(Min + V * K);
			}
			N = InNum;
			Cell = InCell;
			Origin = -(InNum - 1) * InCell / 2.0;
			return true;
		}
		bool IsValid() const { return N > 1; }
		/** 端から端までの半分(m) */
		double Half() const { return -Origin; }
		double At(double X, double Z) const
		{
			if (N < 2) { return 0.0; }
			const double Fx = Clamp((X - Origin) / Cell, 0.0, N - 1.0001);
			const double Fz = Clamp((Z - Origin) / Cell, 0.0, N - 1.0001);
			const int I = static_cast<int>(Fx);
			const int J = static_cast<int>(Fz);
			const double U = Fx - I;
			const double V = Fz - J;
			const int K = J * N + I;
			const double A = H[K];
			const double B = H[K + 1];
			const double C = H[K + N];
			const double D = H[K + N + 1];
			return U + V <= 1.0 ? A + (B - A) * U + (C - A) * V : D + (C - D) * (1.0 - U) + (B - D) * (1.0 - V);
		}

	private:
		TBuffer<float> H;
		int N = 0;
		double Cell = 1.0;
		double Origin = 0.0;
	};

	/** water.bin の頭にある説明(JSON)の読み手。知らない項目は読み飛ばすので、後から項目が増えても困らない */
	class FHeadReader
	{
	public:
		FHeadReader(const char* InAt, const char* InEnd) : P(InAt), End(InEnd) {}
		bool IsOk() const { return bOk; }

		/** { … } を読む。OnKey(名前) が値を1つ読むこと。要らなければ Skip() */
		template <typename TFunc>
		void Object(TFunc&& OnKey)
		{
			if (!Take('{')) { return; }
			if (Peek() == '}') { ++P; return; }
			while (bOk)
			{
				char Key[24];
				Text(Key, static_cast<int>(sizeof(Key)));
				if (!Take(':')) { return; }
				OnKey(static_cast<const char*>(Key));
				if (!bOk) { return; }
				if (Peek() == ',') { ++P; continue; }
				Take('}');
				return;
			}
		}
		/** [ … ] を読む。OnItem() が値を1つ読むこと */
		template <typename TFunc>
		void Array(TFunc&& OnItem)
		{
			if (!Take('[')) { return; }
			if (Peek() == ']') { ++P; return; }
			while (bOk)
			{
				OnItem();
				if (!bOk) { return; }
				if (Peek() == ',') { ++P; continue; }
				Take(']');
				return;
			}
		}
		double Number()
		{
			Peek();
			double Sign = 1.0;
			if (P < End && *P == '-') { Sign = -1.0; ++P; }
			double M = 0.0;
			int Ten = 0;
			bool bAny = false;
			for (; P < End && *P >= '0' && *P <= '9'; ++P) { M = M * 10.0 + (*P - '0'); bAny = true; }
			if (P < End && *P == '.')
			{
				for (++P; P < End && *P >= '0' && *P <= '9'; ++P) { M = M * 10.0 + (*P - '0'); --Ten; bAny = true; }
			}
			if (!bAny) { bOk = false; return 0.0; }
			if (P < End && (*P == 'e' || *P == 'E'))
			{
				++P;
				int ExpSign = 1;
				if (P < End && (*P == '+' || *P == '-')) { ExpSign = *P == '-' ? -1 : 1; ++P; }
				int Exp = 0;
				for (; P < End && *P >= '0' && *P <= '9'; ++P) { if (Exp < 400) { Exp = Exp * 10 + (*P - '0'); } }
				Ten += ExpSign * Exp;
			}
			double Scale = 1.0;
			for (int I = Ten < 0 ? -Ten : Ten; I > 0; --I) { Scale *= 10.0; }
			return Sign * (Ten < 0 ? M / Scale : M * Scale);
		}
		int Int() { return static_cast<int>(Number()); }
		/** 入りきらない分は切る（読み飛ばしはする） */
		void Text(char* Out, int Cap)
		{
			int N = 0;
			if (!Take('"')) { Out[0] = 0; return; }
			while (P < End && *P != '"')
			{
				if (*P == '\\') { ++P; if (P >= End) { break; } }
				if (N < Cap - 1) { Out[N++] = *P; }
				++P;
			}
			Out[N] = 0;
			Take('"');
		}
		/** 値が null なら読み進めて true */
		bool Null()
		{
			if (Peek() != 'n') { return false; }
			Skip();
			return bOk;
		}
		/** 値を1つ読み飛ばす */
		void Skip()
		{
			const char C = Peek();
			if (C == '{') { Object([this](const char*) { Skip(); }); }
			else if (C == '[') { Array([this]() { Skip(); }); }
			else if (C == '"') { char Tmp[2]; Text(Tmp, 2); }
			else if (C == '-' || (C >= '0' && C <= '9')) { Number(); }
			else
			{
				// true / false / null
				const char* From = P;
				while (P < End && *P >= 'a' && *P <= 'z') { ++P; }
				if (P == From) { bOk = false; }
			}
		}

	private:
		char Peek()
		{
			while (P < End && (*P == ' ' || *P == '\n' || *P == '\r' || *P == '\t')) { ++P; }
			if (P >= End) { bOk = false; return 0; }
			return *P;
		}
		bool Take(char C)
		{
			if (Peek() != C) { bOk = false; return false; }
			++P;
			return true;
		}

		const char* P;
		const char* End;
		bool bOk = true;
	};

	enum class EKind : uint8_t { Dry, River, Sea };

	/** 段差で落ちる水（堰・滝） */
	struct FFall
	{
		int Row = 0;
		/** 高い滝（1つしかない大滝など）。堰なら false */
		bool bFall = false;
		double Top = 0.0;
		double Bottom = 0.0;
		double Width = 0.0;
		double X = 0.0;
		double Z = 0.0;
		/** 落ちる向き */
		double Dx = 0.0;
		double Dz = 0.0;
	};

	/** 急な所（川底に沿って勢いよく下る短い区間） */
	struct FChute
	{
		double Top = 0.0;
		double Bottom = 0.0;
		double Width = 0.0;
		double X = 0.0;
		double Z = 0.0;
		/** 流れる向き */
		double Dx = 0.0;
		double Dz = 0.0;
	};

	/** 川1本。流れに沿った行(Rows)と、岸から岸までの列(Cols)の升目 */
	struct FRiver
	{
		char Id[16] = {};
		int Rows = 0;
		int Cols = 0;
		TBuffer<float> X, Z, Y, U, V;
		TBuffer<uint8_t> Foam, Turb, Fade, Sea;
		/** 段差のある行 = 1（上と下の水面をなめらかにつながない） */
		TBuffer<uint8_t> Step;
		TBuffer<FFall> Falls;
		TBuffer<FChute> Chutes;
	};

	struct FSeaHead
	{
		double Level = 0.0;
		double X0 = 0.0;
		double Z0 = 0.0;
		double Cell = 1.0;
		int Nx = 0;
		int Nz = 0;
		double TMax = 0.0;
		double Kx = 0.0;
		double Kz = 0.0;
		double C0 = 1.0;
	};

	/** 波を除いた、海のある1点の様子 */
	struct FSeaState
	{
		/** 波頭が届くまでの時間(秒) */
		double T = 0.0;
		/** 波の届きやすさ 0..1（防波堤のかげでは小さい） */
		double Shelter = 0.0;
		/** 岸までの距離(m)。陸はマイナス */
		double Shore = 0.0;
		/** 静かなときの水の深さ(m)。陸はマイナス */
		double Depth = 0.0;
		/** 浜らしさ 0..1 */
		double Beach = 0.0;
		bool bWater = false;
	};

	/** 岩に波が当たってしぶきが上がる点 */
	struct FSpray
	{
		double X = 0.0;
		double Z = 0.0;
		/** 波頭が届くまでの時間(秒) */
		double T = 0.0;
		/** 波の届きやすさ 0..1 */
		double Shelter = 0.0;
	};

	/** 川の水面のある1点 */
	struct FRiverPoint
	{
		int River = -1;
		int Row = 0;
		double Y = 0.0;
		double U = 0.0;
		double V = 0.0;
		/** 河口で海に混ざる度合い 0..1 */
		double Sea = 0.0;
		double Foam = 0.0;
		double Fade = 0.0;
	};

	/** 水のある1点 */
	struct FPoint
	{
		EKind Kind = EKind::Dry;
		/** 水面の高さ(m) */
		double Y = 0.0;
		/** 流速(m/s) */
		double U = 0.0;
		double V = 0.0;
		/** 海のとき: 波の位相（2πの倍数で波頭） */
		double Crest = 0.0;
		FRiverPoint River;
	};

	class FWater
	{
	public:
		/** water.bin を読む。地面の高さは先に読んでおく（海の深さに使う）。うまくいかなければ Why に理由 */
		bool Load(const uint8_t* Bytes, size_t Size, const FHeight& Ground, const char*& Why)
		{
			Rivers.Resize(0);
			Sprays.Resize(0);
			SeaCells.Resize(0);
			bSea = bLoaded = false;
			Height = &Ground;
			Why = "short";
			if (Size < 8) { return false; }
			const size_t HeadSize = Read32(Bytes);
			if (HeadSize < 2 || HeadSize > Size - 4) { return false; }

			// 1回目: 川の本数を数える
			Why = "head";
			int RiverNum = 0;
			{
				FHeadReader R(reinterpret_cast<const char*>(Bytes) + 4, reinterpret_cast<const char*>(Bytes) + 4 + HeadSize);
				R.Object([&](const char* Key)
				{
					if (Is(Key, "rivers")) { R.Array([&]() { ++RiverNum; R.Skip(); }); }
					else { R.Skip(); }
				});
				if (!R.IsOk() || RiverNum > 250) { return false; }
			}
			Rivers.Resize(RiverNum);

			// 2回目: 中身
			const uint8_t* Base = Bytes + 4 + HeadSize;
			const size_t Left = Size - 4 - HeadSize;
			bool bFit = true;
			bool bHasSea = false;
			FHeadReader R(reinterpret_cast<const char*>(Bytes) + 4, reinterpret_cast<const char*>(Bytes) + 4 + HeadSize);
			int Index = 0;
			R.Object([&](const char* Key)
			{
				if (Is(Key, "rivers")) { R.Array([&]() { bFit = ReadRiver(R, Base, Left, Rivers[Index++]) && bFit; }); }
				else if (Is(Key, "sea") && !IsNull(R)) { bHasSea = true; bFit = ReadSea(R, Base, Left) && bFit; }
				else { R.Skip(); }
			});
			if (!R.IsOk()) { return false; }
			Why = "range";
			if (!bFit) { Rivers.Resize(0); return false; }
			bSea = bHasSea;
			BuildLookup();
			bLoaded = true;
			Why = "";
			return true;
		}

		bool IsLoaded() const { return bLoaded; }
		bool HasSea() const { return bSea; }
		void SetTime(double Time) { Table.Phases(Time, Ph); }
		/** 位相8つ。材質へ渡す（Ph0 = 先の4つ、Ph1 = 後の4つ） */
		const double* Phases() const { return Ph; }
		const FWaveTable& Waves() const { return Table; }
		const TBuffer<FRiver>& GetRivers() const { return Rivers; }
		const FSeaHead& SeaHead() const { return Head; }
		const TBuffer<FSpray>& GetSprays() const { return Sprays; }

		/** 川の升目の上の位置を探す。川の外なら false */
		bool RiverAt(double X, double Z, FRiverPoint& Out) const
		{
			const int Cx = Cell2(X);
			const int Cz = Cell2(Z);
			if (Cx < 0 || Cz < 0 || Cx >= LookupNum || Cz >= LookupNum || CellRiver.Num() == 0) { return false; }
			const int M = Cz * LookupNum + Cx;
			const int Id = CellRiver[M];
			if (Id == 0) { return false; }
			const FRiver& R = Rivers[Id - 1];
			const int Nn = R.Cols;
			// 行の線のどちら側にいるか（外積）
			auto Side = [&R, Nn, X, Z](int Row)
			{
				const int A = Row * Nn;
				const int B = A + Nn - 1;
				return (static_cast<double>(R.X[B]) - R.X[A]) * (Z - R.Z[A]) - (static_cast<double>(R.Z[B]) - R.Z[A]) * (X - R.X[A]);
			};
			int I = CellRow[M];
			if (I > R.Rows - 2) { I = R.Rows - 2; }
			const int K0 = I * Nn;
			const int Mid = Nn >> 1;
			const double Turn = (static_cast<double>(R.X[K0 + Nn - 1]) - R.X[K0]) * (static_cast<double>(R.Z[K0 + Nn + Mid]) - R.Z[K0 + Mid])
				- (static_cast<double>(R.Z[K0 + Nn - 1]) - R.Z[K0]) * (static_cast<double>(R.X[K0 + Nn + Mid]) - R.X[K0 + Mid]);
			const double Dir = Turn < 0.0 ? -1.0 : 1.0;
			double A = Side(I) * Dir;
			for (int Q = 0; Q < 14; ++Q)
			{
				if (A < 0.0 && I > 0) { --I; A = Side(I) * Dir; continue; }
				if (I >= R.Rows - 2) { break; }
				const double Next = Side(I + 1) * Dir;
				if (!(Next >= 0.0)) { break; }
				++I;
				A = Next;
			}
			if (A < 0.0) { return false; }
			double B = Side(I + 1) * Dir;
			if (B > 0.0) { return false; }

			const int K = I * Nn;
			const int L = K + Nn;
			A /= std::hypot(static_cast<double>(R.X[K + Nn - 1]) - R.X[K], static_cast<double>(R.Z[K + Nn - 1]) - R.Z[K]);
			B /= -std::hypot(static_cast<double>(R.X[L + Nn - 1]) - R.X[L], static_cast<double>(R.Z[L + Nn - 1]) - R.Z[L]);
			const double T = A / Larger(1e-6, A + B);
			const double X0 = R.X[K] + (static_cast<double>(R.X[L]) - R.X[K]) * T;
			const double Z0 = R.Z[K] + (static_cast<double>(R.Z[L]) - R.Z[K]) * T;
			const double X1 = R.X[K + Nn - 1] + (static_cast<double>(R.X[L + Nn - 1]) - R.X[K + Nn - 1]) * T;
			const double Z1 = R.Z[K + Nn - 1] + (static_cast<double>(R.Z[L + Nn - 1]) - R.Z[K + Nn - 1]) * T;
			const double Dx = X1 - X0;
			const double Dz = Z1 - Z0;
			const double Len = Dx * Dx + Dz * Dz;
			const double N = ((X - X0) * Dx + (Z - Z0) * Dz) / (Len != 0.0 ? Len : 1.0);
			if (!(N >= 0.0 && N <= 1.0)) { return false; }

			const double Jf = Smaller(Nn - 1.001, N * (Nn - 1));
			const int J = static_cast<int>(Jf);
			const double W = Jf - J;
			auto Blend = [K, L, J, W, T](const auto& Buf)
			{
				return (Buf[K + J] * (1.0 - W) + Buf[K + J + 1] * W) * (1.0 - T) + (Buf[L + J] * (1.0 - W) + Buf[L + J + 1] * W) * T;
			};
			Out.River = Id - 1;
			Out.Row = I;
			Out.Y = R.Step[I] ? static_cast<double>(R.Y[(T < 0.5 ? K : L) + J]) : Blend(R.Y);
			Out.U = Blend(R.U);
			Out.V = Blend(R.V);
			Out.Sea = Blend(R.Sea) / 255.0;
			Out.Foam = Blend(R.Foam) / 255.0;
			Out.Fade = Blend(R.Fade) / 255.0;
			return true;
		}

		/** 波のある海面の高さ。海の升目の外なら false。Crest には波の位相が入る */
		bool SeaAt(double X, double Z, double& OutY, double& Crest) const
		{
			if (!bSea || Z < Head.Z0) { return false; }
			const FTap F = Tap(X, Z);
			if (F.Water < 0.5) { return false; }
			const double* S = Table.S;
			const double T = F.T;
			const double A = F.Shelter;
			const double Dep = F.Depth;
			const double N1 = 0.55 * std::sin(X * 0.031 + 1.3 * std::sin(Z * 0.021)) + 0.35 * std::sin(X * 0.083 + 2.1 + Z * 0.05);
			const double T1 = Ph[0] - S[0] * T + N1;
			const double T2 = Ph[1] - S[1] * T + 1.7 * N1 + 1.0;
			const double T3 = Ph[2] - S[2] * T + 2.6 * N1 + 2.4;
			const double Grp = 0.8 + 0.3 * std::sin(Ph[3] - Table.Group * T + X * 0.013);
			const double Dm = Larger(Dep, 0.02);
			const double Shoal = Clamp(std::pow(9.0 / Larger(Dep, 0.3), 0.25), 1.0, 1.9);
			const double Ar = SwellAmp[0] * A * Grp * Shoal;
			const double Lim = 0.36 * Dm;
			const double Am = Smaller(Ar, Lim);
			const double Br = Smooth(0.25, 0.95, Ar / Lim);
			const double Th = T1 + 0.62 * Br * std::cos(T1);
			const double Q = 0.5 + 0.5 * std::cos(Th);
			const double Pr = std::cos(Th) * (1.0 - Br) + (2.0 * Q * Q * Q - 0.625) * Br;
			const double Dk = Smaller(1.0, Dm / 3.0);
			double H = Am * Pr + A * Dk * (SwellAmp[1] * std::cos(T2) + SwellAmp[2] * std::cos(T3));
			const double Ck = (0.25 + 0.75 * A) * Smooth(0.15, 2.4, Dep);
			for (int I = 0; I < ChopNum; ++I) { H += Ck * ChopAmp[I] * std::sin(Table.Kx[I] * X + Table.Kz[I] * Z - Ph[SwellNum + 1 + I]); }

			// 浜へ駆け上がって引く水
			double U = (Ph[0] - S[0] * F.ShoreT + N1) / Tau + 0.92;
			U -= std::floor(U);
			const double Run = (0.1 + 0.3 * F.Beach) * Larger(A, 0.12) * (0.8 + 0.3 * std::sin(Ph[3] - Table.Group * F.ShoreT + X * 0.013)) * (0.86 + 0.14 * std::sin(X * 0.37 + 1.7 * std::sin(X * 0.11)));
			const double Rise = U < 0.3 ? std::sin(U / 0.3 * Tau / 4.0) : 0.5 + 0.5 * std::cos((U - 0.3) / 0.7 * Tau / 2.0);
			H += Run * Rise * std::exp(-Larger(F.ShoreD, 0.0) / 5.0);
			OutY = Head.Level + H;
			Crest = Th;
			return true;
		}

		/** その場所の水面。乾いていれば false（Kind は Dry） */
		bool At(double X, double Z, FPoint& Out) const
		{
			Out.Kind = EKind::Dry;
			Out.U = Out.V = 0.0;
			if (!bLoaded) { return false; }
			const double G = Height->At(X, Z);
			FRiverPoint& R = Out.River;
			R.River = -1;
			if (RiverAt(X, Z, R) && R.Y > G)
			{
				Out.Y = R.Y;
				Out.Kind = EKind::River;
				double S = 0.0;
				if (R.Sea > 0.001 && SeaAt(X, Z, S, Out.Crest))
				{
					Out.Y += (S - Out.Y) * R.Sea;
					if (R.Sea > 0.6) { Out.Kind = EKind::Sea; }
				}
				if (Out.Y < G) { Out.Kind = EKind::Dry; }
			}
			if (Out.Kind == EKind::Dry)
			{
				double S = 0.0;
				if (SeaAt(X, Z, S, Out.Crest) && S > G) { Out.Y = S; Out.Kind = EKind::Sea; }
			}
			return Out.Kind != EKind::Dry;
		}

		/** 水面と流速。川は流れ、海は寄せ引きと、沖へ出過ぎた物の押し戻し */
		bool FlowAt(double X, double Z, FPoint& Out) const
		{
			if (!At(X, Z, Out)) { return false; }
			if (Out.Kind == EKind::River) { Out.U = Out.River.U; Out.V = Out.River.V; return true; }
			if (bSea)
			{
				const FTap F = Tap(X, Z);
				constexpr double E = 1.5;
				const double Gx = Tap(X + E, Z).T - F.T;
				const double Gz = Tap(X, Z + E).T - F.T;
				const double Len = std::hypot(Gx, Gz);
				const double L = Len != 0.0 ? Len : 1.0;
				const double Dep = Larger(0.3, F.Depth);
				const double A = std::cos(Out.Crest) * std::sqrt(9.81 / Dep) * 0.26 * F.Shelter * Smooth(9.0, 1.0, Dep) * 1.1;
				Out.U = Gx / L * A;
				Out.V = Gz / L * A;
			}
			double Px = 0.0;
			double Pz = 0.0;
			PushBack(X, Z, Px, Pz);
			Out.U += Px;
			Out.V += Pz;
			return true;
		}

		/** 沖へ出過ぎた物を戻す流れ(m/s) */
		static void PushBack(double X, double Z, double& U, double& V)
		{
			V = -Smooth(468.0, 505.0, Z) * 3.4;
			const double E = Smaller(1.0, Larger(0.0, std::fabs(X) - 478.0) / 30.0);
			U = X < 0.0 ? E * 3.0 : -E * 3.0;
		}

		/** 海の升目の様子。升目の外なら false */
		bool SeaStateAt(double X, double Z, FSeaState& Out) const
		{
			if (!bSea || Z < Head.Z0) { return false; }
			const FTap F = Tap(X, Z);
			Out.T = F.T;
			Out.Shelter = F.Shelter;
			Out.Shore = F.ShoreD;
			Out.Depth = F.Depth;
			Out.Beach = F.Beach;
			Out.bWater = F.Water >= 0.5;
			return true;
		}

		/** 波頭が届くまでの時間が T の場所の、大きなうねりの進み具合 0..1。1 から 0 へ戻った瞬間が、波頭の当たったとき */
		double SwellTurn(double X, double Z, double T) const
		{
			const double N1 = 0.55 * std::sin(X * 0.031 + 1.3 * std::sin(Z * 0.021)) + 0.35 * std::sin(X * 0.083 + 2.1 + Z * 0.05);
			const double U = (Ph[0] - Table.S[0] * T + N1) / Tau;
			return U - std::floor(U);
		}

		/** 地図に重ねる水の絵。N×N 画素で村の地面全体、1画素4バイト（青・緑・赤・不透明度）。水の無い所は透明 */
		void PaintMap(int N, uint8_t* Bgra) const
		{
			auto Mix = [](const double* A, const double* B, double K, double* Out) { for (int C = 0; C < 3; ++C) { Out[C] = A[C] + (B[C] - A[C]) * K; } };
			static constexpr double Shallow[3] = { 86.0, 170.0, 178.0 };
			static constexpr double Middle[3] = { 47.0, 118.0, 144.0 };
			static constexpr double Deep[3] = { 24.0, 66.0, 95.0 };
			static constexpr double Stream[3] = { 63.0, 127.0, 149.0 };
			static constexpr double White[3] = { 238.0, 246.0, 246.0 };
			static constexpr double Sand[3] = { 214.0, 196.0, 150.0 };
			const double Half = Height ? Height->Half() : 512.0;
			for (int J = 0; J < N; ++J)
			{
				for (int I = 0; I < N; ++I)
				{
					const double X = ((I + 0.5) / N * 2.0 - 1.0) * Half;
					const double Z = ((J + 0.5) / N * 2.0 - 1.0) * Half;
					double Rgb[3] = { 0.0, 0.0, 0.0 };
					double Alpha = 0.0;
					FSeaState S;
					FRiverPoint R;
					// 河口は川の色から海の色へなじませる。波打ち際の白は川の中には描かない
					const bool bRiver = bLoaded && RiverAt(X, Z, R) && Height && R.Y > Height->At(X, Z) - 0.05;
					if (bLoaded && SeaStateAt(X, Z, S))
					{
						if (S.bWater && S.Depth > 0.0)
						{
							Mix(Shallow, Middle, Smooth(0.5, 4.0, S.Depth), Rgb);
							Mix(Rgb, Deep, Smooth(4.0, 13.0, S.Depth), Rgb);
							Mix(Rgb, White, bRiver ? 0.0 : 0.75 * Smooth(3.5, 0.6, S.Shore), Rgb);
							if (bRiver) { Mix(Stream, Rgb, Smooth(0.0, 1.0, R.Sea), Rgb); }
							Alpha = 1.0;
						}
						else if (S.Shore > -5.0 && S.Shore <= 0.5 && S.Beach > 0.4) { Mix(Sand, Sand, 0.0, Rgb); Alpha = 0.8 * Smooth(-5.0, -2.0, S.Shore); }
					}
					if (bRiver && Alpha < 1.0)
					{
						Mix(Stream, White, 0.55 * Smooth(0.45, 0.9, R.Foam) * (1.0 - Smooth(0.0, 0.05, R.Sea)), Rgb);
						Alpha = 1.0;
					}
					uint8_t* Out = Bgra + (static_cast<size_t>(J) * static_cast<size_t>(N) + static_cast<size_t>(I)) * 4;
					for (int C = 0; C < 3; ++C) { Out[2 - C] = static_cast<uint8_t>(Clamp(Rgb[C], 0.0, 255.0)); }
					Out[3] = static_cast<uint8_t>(Clamp(Alpha, 0.0, 1.0) * 255.0);
				}
			}
		}

	private:
		struct FTap
		{
			double T = 0.0;
			double Shelter = 0.0;
			double ShoreD = 0.0;
			double ShoreT = 0.0;
			double Depth = 0.0;
			double Beach = 0.0;
			double Murk = 0.0;
			double Water = 0.0;
		};
		static constexpr int SeaValues = 8;
		static constexpr int LookupNum = 512;

		static int Cell2(double V) { return static_cast<int>(std::floor((V + LookupNum) / 2.0)); }
		static bool Is(const char* A, const char* B) { return std::strcmp(A, B) == 0; }
		static uint32_t Read32(const uint8_t* B) { return static_cast<uint32_t>(B[0]) | static_cast<uint32_t>(B[1]) << 8 | static_cast<uint32_t>(B[2]) << 16 | static_cast<uint32_t>(B[3]) << 24; }
		static int Read16(const uint8_t* B, int I) { return B[static_cast<size_t>(I) * 2] | B[static_cast<size_t>(I) * 2 + 1] << 8; }
		/** 値が null なら読み進めて true */
		static bool IsNull(FHeadReader& R)
		{
			FHeadReader Try = R;
			if (!Try.Null()) { return false; }
			R = Try;
			return true;
		}

		/** 海の升目を4点でなめらかに読む。沖の端では、升目の外まで同じ波が続くように混ぜる */
		FTap Tap(double X, double Z) const
		{
			FTap Out;
			const double Qx = Clamp((X - Head.X0) / Head.Cell, 0.0, Head.Nx - 1.001);
			const double Qz = Clamp((Z - Head.Z0) / Head.Cell, 0.0, Head.Nz - 1.001);
			const int I = static_cast<int>(Qx);
			const int J = static_cast<int>(Qz);
			const double U = Qx - I;
			const double V = Qz - J;
			const float* C00 = &SeaCells[(J * Head.Nx + I) * SeaValues];
			const float* C10 = C00 + SeaValues;
			const float* C01 = C00 + Head.Nx * SeaValues;
			const float* C11 = C01 + SeaValues;
			const double W0 = (1.0 - U) * (1.0 - V);
			const double W1 = U * (1.0 - V);
			const double W2 = (1.0 - U) * V;
			const double W3 = U * V;
			double F[SeaValues];
			for (int C = 0; C < SeaValues; ++C) { F[C] = C00[C] * W0 + C10[C] * W1 + C01[C] * W2 + C11[C] * W3; }
			const double End = Head.Z0 + (Head.Nz - 1) * Head.Cell;
			const double O = Smooth(End - 60.0, End - 4.0, Z);
			if (O > 0.0)
			{
				F[0] += ((Head.Kx * X + Head.Kz * (Z - 600.0)) / Head.C0 + 12.0 - F[0]) * O;
				F[1] += (1.0 - F[1]) * O;
				F[2] += (300.0 - F[2]) * O;
				F[4] += (14.0 - F[4]) * O;
			}
			Out.T = F[0];
			Out.Shelter = F[1];
			Out.ShoreD = F[2];
			Out.ShoreT = F[3];
			Out.Depth = F[4];
			Out.Beach = F[5];
			Out.Murk = F[6];
			Out.Water = F[7];
			return Out;
		}

		/** 川1本を読む。大きさや場所がファイルに収まらなければ false */
		static bool ReadRiver(FHeadReader& R, const uint8_t* Base, size_t Left, FRiver& Out)
		{
			double Y0 = 0.0;
			double Y1 = 0.0;
			// ファイルの中の並び: X Z Y(16bit) U V F(泡) Q(荒れ) A(端の薄まり) K(海との混ざり)
			static constexpr const char* Names[] = { "X", "Z", "Y", "U", "V", "F", "Q", "A", "K" };
			constexpr int NameNum = 9;
			double Chunk[NameNum];
			for (double& C : Chunk) { C = -1.0; }
			R.Object([&](const char* Key)
			{
				if (Is(Key, "id")) { R.Text(Out.Id, static_cast<int>(sizeof(Out.Id))); return; }
				if (Is(Key, "ns")) { Out.Rows = R.Int(); return; }
				if (Is(Key, "nn")) { Out.Cols = R.Int(); return; }
				if (Is(Key, "y0")) { Y0 = R.Number(); return; }
				if (Is(Key, "y1")) { Y1 = R.Number(); return; }
				if (Is(Key, "falls")) { R.Array([&]() { Out.Falls.Add(ReadFall(R)); }); return; }
				if (Is(Key, "chutes")) { R.Array([&]() { Out.Chutes.Add(ReadChute(R)); }); return; }
				for (int I = 0; I < NameNum; ++I)
				{
					if (Is(Key, Names[I])) { Chunk[I] = R.Number(); return; }
				}
				R.Skip();
			});
			if (!R.IsOk() || Out.Rows < 2 || Out.Cols < 2 || Out.Rows > 65535 || Out.Cols > 4096) { return false; }
			const int N = Out.Rows * Out.Cols;
			for (int I = 0; I < NameNum; ++I)
			{
				const double Bytes = static_cast<double>(N) * (I < 3 ? 2.0 : 1.0);
				if (Chunk[I] < 0.0 || Chunk[I] + Bytes > static_cast<double>(Left)) { return false; }
			}
			auto At = [&](int I) { return Base + static_cast<size_t>(Chunk[I]); };
			Out.X.Resize(N);
			Out.Z.Resize(N);
			Out.Y.Resize(N);
			Out.U.Resize(N);
			Out.V.Resize(N);
			Out.Foam.Resize(N);
			Out.Turb.Resize(N);
			Out.Fade.Resize(N);
			Out.Sea.Resize(N);
			for (int I = 0; I < N; ++I)
			{
				Out.X[I] = static_cast<float>(Read16(At(0), I) / 65535.0 * 1200.0 - 600.0);
				Out.Z[I] = static_cast<float>(Read16(At(1), I) / 65535.0 * 1200.0 - 600.0);
				Out.Y[I] = static_cast<float>(Y0 + Read16(At(2), I) / 65535.0 * (Y1 - Y0));
				Out.U[I] = static_cast<float>((At(3)[I] - 128) / 127.0 * 6.0);
				Out.V[I] = static_cast<float>((At(4)[I] - 128) / 127.0 * 6.0);
				Out.Foam[I] = At(5)[I];
				Out.Turb[I] = At(6)[I];
				Out.Fade[I] = At(7)[I];
				Out.Sea[I] = At(8)[I];
			}
			Out.Step.Resize(Out.Rows);
			for (const FFall& F : Out.Falls)
			{
				if (F.Row >= 0 && F.Row < Out.Rows) { Out.Step[F.Row] = 1; }
			}
			return true;
		}

		static FFall ReadFall(FHeadReader& R)
		{
			FFall F;
			R.Object([&](const char* Key)
			{
				if (Is(Key, "row")) { F.Row = R.Int(); }
				else if (Is(Key, "kind")) { char Kind[8]; R.Text(Kind, 8); F.bFall = Is(Kind, "fall"); }
				else if (Is(Key, "top")) { F.Top = R.Number(); }
				else if (Is(Key, "bottom")) { F.Bottom = R.Number(); }
				else if (Is(Key, "width")) { F.Width = R.Number(); }
				else if (Is(Key, "x")) { F.X = R.Number(); }
				else if (Is(Key, "z")) { F.Z = R.Number(); }
				else if (Is(Key, "dx")) { F.Dx = R.Number(); }
				else if (Is(Key, "dz")) { F.Dz = R.Number(); }
				else { R.Skip(); }
			});
			return F;
		}

		static FChute ReadChute(FHeadReader& R)
		{
			FChute C;
			R.Object([&](const char* Key)
			{
				if (Is(Key, "top")) { C.Top = R.Number(); }
				else if (Is(Key, "bottom")) { C.Bottom = R.Number(); }
				else if (Is(Key, "width")) { C.Width = R.Number(); }
				else if (Is(Key, "x")) { C.X = R.Number(); }
				else if (Is(Key, "z")) { C.Z = R.Number(); }
				else if (Is(Key, "dx")) { C.Dx = R.Number(); }
				else if (Is(Key, "dz")) { C.Dz = R.Number(); }
				else { R.Skip(); }
			});
			return C;
		}

		bool ReadSea(FHeadReader& R, const uint8_t* Base, size_t Left)
		{
			// ファイルの中の並び: T TS D(16bit) A(届きやすさ) B(浜らしさ) P(濁り) W(海か)
			static constexpr const char* Names[] = { "T", "TS", "D", "A", "B", "P", "W" };
			constexpr int NameNum = 7;
			double Chunk[NameNum];
			for (double& C : Chunk) { C = -1.0; }
			R.Object([&](const char* Key)
			{
				if (Is(Key, "level")) { Head.Level = R.Number(); return; }
				if (Is(Key, "x0")) { Head.X0 = R.Number(); return; }
				if (Is(Key, "z0")) { Head.Z0 = R.Number(); return; }
				if (Is(Key, "cell")) { Head.Cell = R.Number(); return; }
				if (Is(Key, "nx")) { Head.Nx = R.Int(); return; }
				if (Is(Key, "nz")) { Head.Nz = R.Int(); return; }
				if (Is(Key, "tmax")) { Head.TMax = R.Number(); return; }
				if (Is(Key, "kx")) { Head.Kx = R.Number(); return; }
				if (Is(Key, "kz")) { Head.Kz = R.Number(); return; }
				if (Is(Key, "c0")) { Head.C0 = R.Number(); return; }
				if (Is(Key, "spray")) { R.Array([&]() { Sprays.Add(ReadSpray(R)); }); return; }
				for (int I = 0; I < NameNum; ++I)
				{
					if (Is(Key, Names[I])) { Chunk[I] = R.Number(); return; }
				}
				R.Skip();
			});
			if (!R.IsOk() || Head.Nx < 2 || Head.Nz < 2 || Head.Nx > 8192 || Head.Nz > 8192 || !(Head.Cell > 0.0) || Head.C0 == 0.0) { return false; }
			const int N = Head.Nx * Head.Nz;
			for (int I = 0; I < NameNum; ++I)
			{
				const double Bytes = static_cast<double>(N) * (I < 3 ? 2.0 : 1.0);
				if (Chunk[I] < 0.0 || Chunk[I] + Bytes > static_cast<double>(Left)) { return false; }
			}
			auto At = [&](int I) { return Base + static_cast<size_t>(Chunk[I]); };
			const double K = Head.TMax / 65535.0;
			SeaCells.Resize(N * SeaValues);
			for (int I = 0; I < N; ++I)
			{
				const double X = Head.X0 + (I % Head.Nx) * Head.Cell;
				const double Z = Head.Z0 + (I / Head.Nx) * Head.Cell;
				// 地面の升目の外は、沖へ向かってゆるく深くなる
				double Ground = Height->At(Clamp(X, -511.9, 511.9), Smaller(Z, 511.9));
				if (Z > 511.0) { Ground -= (Z - 511.0) * 0.05; }
				float* C = &SeaCells[I * SeaValues];
				C[0] = static_cast<float>(Read16(At(0), I) * K);
				C[1] = static_cast<float>(At(3)[I] / 255.0);
				C[2] = static_cast<float>(Read16(At(2), I) / 100.0 - 300.0);
				C[3] = static_cast<float>(Read16(At(1), I) * K);
				C[4] = static_cast<float>(Clamp(Head.Level - Ground, -30.0, 30.0));
				C[5] = static_cast<float>(At(4)[I] / 255.0);
				C[6] = static_cast<float>(At(5)[I] / 255.0);
				C[7] = static_cast<float>(At(6)[I] / 255.0);
			}
			return true;
		}

		static FSpray ReadSpray(FHeadReader& R)
		{
			FSpray S;
			int I = 0;
			R.Array([&]()
			{
				const double V = R.Number();
				if (I == 0) { S.X = V; }
				else if (I == 1) { S.Z = V; }
				else if (I == 2) { S.T = V; }
				else if (I == 3) { S.Shelter = V; }
				++I;
			});
			return S;
		}

		/** 位置 → 川と行の番号（2m の升目）。毎回すべての行を調べずに済ませる */
		void BuildLookup()
		{
			constexpr int N = LookupNum;
			CellRiver.Resize(N * N);
			CellRow.Resize(N * N);
			TBuffer<float> Best;
			Best.Resize(N * N);
			for (int I = 0; I < N * N; ++I) { Best[I] = 1e9f; }
			for (int Ri = 0; Ri < Rivers.Num(); ++Ri)
			{
				const FRiver& R = Rivers[Ri];
				const int Mid = R.Cols >> 1;
				for (int I = 0; I < R.Rows; ++I)
				{
					for (int J = 0; J < R.Cols; ++J)
					{
						const int K = I * R.Cols + J;
						const int Cx = Cell2(R.X[K]);
						const int Cz = Cell2(R.Z[K]);
						for (int B = -1; B <= 1; ++B)
						{
							for (int A = -1; A <= 1; ++A)
							{
								const int P = Cx + A;
								const int Q = Cz + B;
								if (P < 0 || Q < 0 || P >= N || Q >= N) { continue; }
								const int M = Q * N + P;
								const double D = std::hypot(P * 2 - (N - 1) - static_cast<double>(R.X[K]), Q * 2 - (N - 1) - static_cast<double>(R.Z[K]))
									+ std::abs(J - Mid) * 0.02 + Ri * 0.4;
								if (D < Best[M])
								{
									Best[M] = static_cast<float>(D);
									CellRiver[M] = static_cast<uint8_t>(Ri + 1);
									CellRow[M] = static_cast<uint16_t>(I);
								}
							}
						}
					}
				}
			}
		}

		FWaveTable Table;
		double Ph[PhaseNum] = {};
		const FHeight* Height = nullptr;
		TBuffer<FRiver> Rivers;
		TBuffer<uint8_t> CellRiver;
		TBuffer<uint16_t> CellRow;
		FSeaHead Head;
		TBuffer<float> SeaCells;
		TBuffer<FSpray> Sprays;
		bool bSea = false;
		bool bLoaded = false;
	};
}
