// 海の材質の波の式（Content/Python/basou_hlsl.py の struct BsSea）を、HLSL の型のまねで包んでそのまま組み立て、
// BasouWaves.h（C++が体や船を浮かべるのに使う式）と高さを比べる。tests/test_python.py の Hlsl が呼ぶ。
// 使い方: sea_check <heightmap.bin> <升目の数> <1升の幅> <最低> <最高> <water.bin> <T_raw_sea0..2 を続けた生の並び> <幅> <高さ>
#include "BasouWaves.h"
#include <cstdio>
#include <vector>

namespace Hlsl
{
	struct float3
	{
		float x = 0.f, y = 0.f, z = 0.f;
		float3() = default;
		float3(float A, float B, float C) : x(A), y(B), z(C) {}
	};
	struct float4 { float x = 0.f, y = 0.f, z = 0.f, w = 0.f; };
	struct int3 { int x, y, z; int3(int A, int B, int C) : x(A), y(B), z(C) {} };
	inline float3 operator*(const float3& A, float K) { return { A.x * K, A.y * K, A.z * K }; }
	inline float3 operator+(const float3& A, float K) { return { A.x + K, A.y + K, A.z + K }; }
	inline float floor(float V) { return std::floor(V); }
	inline float3 floor(const float3& V) { return { std::floor(V.x), std::floor(V.y), std::floor(V.z) }; }
	inline float saturate(float V) { return V < 0.f ? 0.f : V > 1.f ? 1.f : V; }
	inline float clamp(float V, float A, float B) { return V < A ? A : V > B ? B : V; }
	inline float frac(float V) { return V - std::floor(V); }
	inline float max(float A, float B) { return A > B ? A : B; }
	inline float min(float A, float B) { return A < B ? A : B; }
	inline float sin(float V) { return std::sin(V); }
	inline float cos(float V) { return std::cos(V); }
	inline float exp(float V) { return std::exp(V); }
	inline float pow(float A, float B) { return std::pow(A, B); }
	struct Texel { float3 rgb; };
	struct Texture2D
	{
		const uint8_t* Ptr = nullptr;
		int W = 0;
		Texel Load(const int3& P) const
		{
			const uint8_t* Q = Ptr + (P.y * W + P.x) * 3;
			return { { static_cast<float>(Q[0]) / 255.f, static_cast<float>(Q[1]) / 255.f, static_cast<float>(Q[2]) / 255.f } };
		}
	};
#include "sea_struct.inl"
}

static std::vector<uint8_t> ReadAll(const char* Path)
{
	std::vector<uint8_t> Out;
	if (FILE* F = std::fopen(Path, "rb"))
	{
		std::fseek(F, 0, SEEK_END);
		Out.resize(static_cast<size_t>(std::ftell(F)));
		std::fseek(F, 0, SEEK_SET);
		if (std::fread(Out.data(), 1, Out.size(), F) != Out.size()) { Out.clear(); }
		std::fclose(F);
	}
	return Out;
}

int main(int Argc, char** Argv)
{
	if (Argc < 10) { return 2; }
	const std::vector<uint8_t> Hm = ReadAll(Argv[1]), Wb = ReadAll(Argv[6]), Tx = ReadAll(Argv[7]);
	const int W = std::atoi(Argv[8]), Hh = std::atoi(Argv[9]);
	const size_t One = static_cast<size_t>(W) * static_cast<size_t>(Hh) * 3;
	BasouWaves::FHeight Height;
	BasouWaves::FWater Water;
	const char* Why = "";
	if (Tx.size() != One * 3 || !Height.Load(Hm.data(), Hm.size(), std::atoi(Argv[2]), std::atof(Argv[3]), std::atof(Argv[4]), std::atof(Argv[5])) || !Water.Load(Wb.data(), Wb.size(), Height, Why)) { std::fprintf(stderr, "読めません %s\n", Why); return 2; }
	Hlsl::Texture2D S[3];
	for (size_t I = 0; I < 3; ++I) { S[I].Ptr = Tx.data() + One * I; S[I].W = W; }
	const BasouWaves::FWaveTable Table;
	long Num = 0;
	double Worst = 0.0, Wx = 0.0, Wz = 0.0, Sum = 0.0;
	for (int Ti = 0; Ti < 24; ++Ti)
	{
		const double Time = 0.37 + Ti * 1.713;
		double Ph[BasouWaves::PhaseNum];
		Table.Phases(Time, Ph);
		Water.SetTime(Time);
		Hlsl::BsSea B;
		B.Ph0 = { static_cast<float>(Ph[0]), static_cast<float>(Ph[1]), static_cast<float>(Ph[2]), static_cast<float>(Ph[3]) };
		B.Ph1 = { static_cast<float>(Ph[4]), static_cast<float>(Ph[5]), static_cast<float>(Ph[6]), static_cast<float>(Ph[7]) };
		for (double Z = 330.3; Z < 700.0; Z += 7.13)
		{
			for (double X = -640.0; X < 640.0; X += 9.17)
			{
				double Y = 0.0, Crest = 0.0;
				if (!Water.SeaAt(X, Z, Y, Crest)) { continue; }
				B.tap(S[0], S[1], S[2], static_cast<float>(X), static_cast<float>(Z));
				const double D = std::fabs(Y - (@LEVEL@ + static_cast<double>(B.wave(static_cast<float>(X), static_cast<float>(Z)))));
				++Num;
				Sum += D;
				if (!(D <= Worst)) { Worst = D; Wx = X; Wz = Z; }
			}
		}
	}
	std::printf("{\"n\": %ld, \"max\": %.6f, \"mean\": %.6f, \"x\": %.1f, \"z\": %.1f}\n", Num, Worst, Num ? Sum / static_cast<double>(Num) : 0.0, Wx, Wz);
	return 0;
}
