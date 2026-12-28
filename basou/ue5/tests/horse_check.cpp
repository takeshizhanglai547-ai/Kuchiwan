// BasouHorse.h を、Web版の馬（horse_ref.mjs の答え）と突き合わせ、蹄が埋まらず・上がり・滑らないかも見る。
// 標準入力: 速さの数、1つの速さのコマ数、続けて1コマ20個の数（体2・脚4本×4・首・頭）
#include "BasouHorse.h"

#include <algorithm>
#include <cstdio>
#include <vector>

int main()
{
	int Speeds = 0;
	int Frames = 0;
	if (std::scanf("%d %d", &Speeds, &Frames) != 2) { return 2; }
	double Worst = 0.0;
	std::printf("{\"rows\":[");
	for (int K = 0; K < Speeds; ++K)
	{
		double V = 0.0;
		int AirFrom = 0;
		if (std::scanf("%lf %d", &V, &AirFrom) != 2) { return 2; }
		BasouHorse::FGait G;
		const double KneeZ[2] = { 0.02, -0.215 };
		const double KneeY[2] = { -0.55, -0.52 };
		for (int I = 0; I < 4; ++I) { G.Legs[I].Setup(I < 2, I % 2 == 1, 1.12, I < 2 ? 0.45 : -0.52, KneeY[I / 2], KneeZ[I / 2]); }
		double Low = 9.0;
		double High = 0.0;
		std::vector<double> Slip;
		bool bOn[4] = {};
		double Last[4] = {};
		for (int T = 0; T < Frames; ++T)
		{
			G.Step(V, 1.0 / 60.0, T >= AirFrom, [](int, double) { return 0.0; });
			double Mine[20] = { G.BodyY, G.Pitch };
			for (int I = 0; I < 4; ++I)
			{
				const BasouHorse::FLeg& L = G.Legs[I];
				Mine[2 + I * 4] = L.OutY;
				Mine[3 + I * 4] = L.OutZ;
				Mine[4 + I * 4] = L.Thigh;
				Mine[5 + I * 4] = L.Shin;
				// 蹄の底3点の世界での位置。BasouVehicle.cpp の並べ方と同じ順で、膝 → 蹄 → 体の傾き
				double Lo = 9.0;
				double Mid = 0.0;
				for (double Dz : { -0.055, 0.0, 0.067 })
				{
					const double Ky = L.OutY + L.KneeY * std::cos(L.Thigh) - L.KneeZ * std::sin(L.Thigh);
					const double Kz = L.OutZ + L.KneeY * std::sin(L.Thigh) + L.KneeZ * std::cos(L.Thigh);
					const double Hy = -(L.Y + L.KneeY);
					const double Hz = (L.bFront ? 0.07 : 0.125) + Dz;
					const double Y = Ky + Hy * std::cos(L.Shin) - Hz * std::sin(L.Shin);
					const double Z = Kz + Hy * std::sin(L.Shin) + Hz * std::cos(L.Shin);
					Lo = std::min(Lo, G.BodyY + Y * std::cos(G.Pitch) - Z * std::sin(G.Pitch));
					if (Dz == 0.0) { Mid = Y * std::sin(G.Pitch) + Z * std::cos(G.Pitch) + V * T / 60.0; }
				}
				if (T >= 120 && T < AirFrom)
				{
					Low = std::min(Low, Lo);
					High = std::max(High, Lo);
					const bool bNow = Lo < 0.012;
					if (bNow && bOn[I]) { Slip.push_back(std::fabs(Mid - Last[I]) * 60.0); }
					bOn[I] = bNow;
				}
				Last[I] = Mid;
			}
			Mine[18] = G.Neck;
			Mine[19] = G.Head;
			for (double M : Mine)
			{
				double R = 0.0;
				if (std::scanf("%lf", &R) != 1) { return 2; }
				Worst = std::max(Worst, std::fabs(M - R));
			}
		}
		std::sort(Slip.begin(), Slip.end());
		std::printf("%s{\"v\":%.2f,\"low\":%.4f,\"high\":%.4f,\"slip\":%.4f}", K ? "," : "", V, Low, High, Slip.empty() ? 99.0 : Slip[Slip.size() / 2]);
	}
	std::printf("],\"worst\":%.9g}\n", Worst);
	return 0;
}
