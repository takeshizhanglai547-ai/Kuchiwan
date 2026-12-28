#pragma once

// 馬の歩き方の計算。Unreal の型を一切使わない素のC++なので、tests/test_horse.py がこれだけを組み立てて、
// Web版の計算（src/player/vehicles.js の _horse）と同じ動きになるかを突き合わせられる。
//
// 蹄の行き先を先に決め、2本の骨（腿・膝下）をそこへ曲げる。地面に着いている間の蹄は、進む速さと同じだけ
// 後ろへ動くので滑らない。座標は馬のモデルのまま: メートル、+Y=上、+Z=前。角度は X 軸まわり（ラジアン）。

#include <cmath>

namespace BasouHorse
{
	constexpr double Turn = 6.283185307179586;

	inline double Clamp(double X, double A, double B) { return X < A ? A : X > B ? B : X; }
	inline double Smooth(double X, double A, double B) { X = Clamp((X - A) / (B - A), 0.0, 1.0); return X * X * (3.0 - 2.0 * X); }

	/** 脚1本。並びは 前左・前右・後左・後右 */
	struct FLeg
	{
		// モデルから決まる数
		bool bFront = false;
		bool bRight = false;
		double Y = 1.12;          // 腿の付け根の高さ
		double Z = 0.0;           // 同じく前後
		double KneeY = -0.55;     // 腿の付け根から見た膝
		double KneeZ = 0.0;
		double L1 = 0.0, L2 = 0.0, F1 = 0.0, F2 = 0.0, HoofZ = 0.0;
		// 動きの途中の数
		double Ground = 0.0;
		double Tilt = 0.0;
		// 答え
		double OutY = 0.0, OutZ = 0.0;     // 腿の付け根
		double Thigh = 0.0, Shin = 0.0;    // 腿と膝下の角度（どちらも体に対して）

		void Setup(bool bInFront, bool bInRight, double InY, double InZ, double InKneeY, double InKneeZ)
		{
			bFront = bInFront; bRight = bInRight; Y = InY; Z = InZ; KneeY = InKneeY; KneeZ = InKneeZ;
			const double Hy = -(Y + KneeY);
			const double Hz = bFront ? 0.075 : 0.13;
			L1 = std::hypot(KneeY, KneeZ);
			L2 = std::hypot(Hy, Hz);
			F1 = std::atan2(KneeZ, -KneeY);
			F2 = std::atan2(Hz, -Hy);
			HoofZ = Z + KneeZ + Hz;
			OutY = Y;
			OutZ = Z;
		}
	};

	struct FGait
	{
		FLeg Legs[4];
		double Phase = 0.0;
		double Air = 0.0;
		double Time = 0.0;
		// 答え: 体の上下と傾き、首・頭・尾の角度
		double BodyY = 0.0, Pitch = 0.0, Neck = 0.0, Head = 0.0, TailX = 0.0, TailZ = 0.0;

		/**
		 * V: 前向きの速さ m/s、bAir: 宙に浮いている、
		 * HoofGround(脚の番号, 蹄の前後の位置): 蹄の真下の地面が、体の足もとの面よりどれだけ高いか(m)。平らなら 0
		 */
		template <typename TGround>
		void Step(double V, double Dt, bool bAir, TGround&& HoofGround)
		{
			Time += Dt;
			const double A = std::fabs(V);
			const double Wt = Smooth(A, 1.9, 3.2);
			const double Wg = Smooth(A, 6.0, 8.5);
			const double On = Smooth(A, 0.08, 0.7);
			const double Stride = (0.34 + 0.24 * std::fmin(A, 2.0)) * (1.0 - Wt) + (0.80 + 0.1 * Wg) * Wt;
			const double Duty = 0.62 - 0.24 * Wt - (0.18 + 0.08 * Clamp((A - 8.0) / 9.0, 0.0, 1.0)) * Wg;
			if (!bAir) { Phase = std::fmod(Phase + V * Duty / Stride * Dt, 1.0); }
			const double G = Phase * Turn;
			Air += ((bAir ? 1.0 : 0.0) - Air) * (1.0 - std::exp(-10.0 * Dt));
			const double Trot = Wt * (1.0 - Wg);
			const double K0 = On * (1.0 - Air);
			BodyY = -K0 * (0.012 + 0.018 * Wt + 0.012 * Wg) + K0 * (Trot * -0.02 * std::cos(2.0 * G - 1.5) + Wg * 0.03 * std::cos(G - 5.0));
			Pitch = K0 * Wg * 0.035 * std::sin(G + 0.9);
			const double C = std::cos(Pitch);
			const double S = std::sin(Pitch);
			for (int I = 0; I < 4; ++I)
			{
				FLeg& L = Legs[I];
				const double Ph = L.bFront ? (L.bRight ? 0.75 + 0.25 * Wt - 0.45 * Wg : 0.25 + 0.25 * Wt - 0.1 * Wg) : (L.bRight ? 0.5 - 0.35 * Wg : 0.0);
				double P = std::fmod(Phase - Ph, 1.0);
				if (P < 0.0) { P += 1.0; }
				double Z = 0.0;
				double Y = 0.0;
				if (P < Duty) { Z = Stride * (0.5 - P / Duty); }
				else
				{
					const double U = (P - Duty) / (1.0 - Duty);
					const double M = -std::fmin((1.0 - Duty) / Duty, 0.7);
					Z = Stride * (-0.5 + U * U * (3.0 - 2.0 * U) + M * U * (2.0 * U - 1.0) * (U - 1.0));
					Y = std::sin(Turn * 0.5 * U) * ((L.bFront ? 0.10 : 0.07) * (1.0 + Wt) + (L.bFront ? 0.12 : 0.13) * Wg);
				}
				Z *= On;
				Y *= On;
				Z += ((L.bFront ? 0.16 : -0.30) - Z) * Air;
				Y += ((L.bFront ? 0.34 : 0.16) - Y) * Air;
				const double Zs = Clamp(Z * 0.25, -0.12, 0.12);
				const double D = bAir ? 0.0 : Clamp(HoofGround(I, L.HoofZ + Z), -0.2, 0.25);
				L.Ground += (D - L.Ground) * std::fmin(1.0, Dt * 25.0);
				Y += L.Ground + 0.065 * std::fabs(std::sin(L.Tilt)) * On;      // 傾いた分は蹄の縁で立つ
				const double Wy = Y - BodyY;
				const double Wz = L.HoofZ + Z;
				const double Ty = Wy * C + Wz * S;
				const double Tz = Wz * C - Wy * S;
				double Py = L.Y;
				const double Pz = L.Z + Zs;
				const double Dz = Tz - Pz;
				const double Mx = (L.L1 + L.L2) * 0.9985;
				const double Need = std::sqrt(std::fmax(0.01, Mx * Mx - Dz * Dz));
				if (Py - Ty > Need) { Py = std::fmax(L.Y - 0.09, Ty + Need); }
				const double Dy = Py - Ty;
				const double Len = Clamp(std::hypot(Dy, Dz), 0.45, Mx);
				const double F = std::atan2(Dz, Dy);
				const double Al = std::acos(Clamp((L.L1 * L.L1 + Len * Len - L.L2 * L.L2) / (2.0 * L.L1 * Len), -1.0, 1.0));
				const double A1 = F + (L.bFront ? Al : -Al);
				const double A2 = std::atan2(Len * std::sin(F) - L.L1 * std::sin(A1), Len * std::cos(F) - L.L1 * std::cos(A1));
				L.Tilt = A2 - L.F2;
				L.OutY = Py;
				L.OutZ = Pz;
				L.Thigh = L.F1 - A1;
				L.Shin = L.F2 - A2;
			}
			const double Nod = K0 * ((1.0 - Wt) * 0.045 * std::sin(2.0 * G) + Trot * 0.015 * std::sin(2.0 * G) + Wg * 0.07 * std::sin(G - 0.6));
			Neck = Nod + On * (0.03 + 0.16 * Wg);
			Head = Neck * 0.3;      // 首が下がった分の7割を起こし、顔を前へ向けておく
			TailX = On * (0.08 * Wt + 0.55 * Wg + 0.07 * std::sin(G - 1.0));
			TailZ = std::sin(Time * 1.3) * 0.05 + 0.06 * On * std::sin(G);
		}
	};
}
