// BasouWaves.h を Unreal なしで組み立て、tests/waves_ref.mjs（Web版の計算）の答えと比べる。tests/test_waves.py が呼ぶ。
// 使い方: waves_check <heightmap.bin> <升目の数> <1升の幅> <最低> <最高> <water.bin> <答えのファイル>
#include "BasouWaves.h"
#include <cstdio>
#include <vector>

namespace
{
	std::vector<uint8_t> ReadAll(const char* Path)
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

	/** 差の最大と、その場所 */
	struct FWorst
	{
		const char* Name;
		double Max = 0.0;
		double X = 0.0, Z = 0.0, T = 0.0;
		long Num = 0;
		void Add(double D, const double* Row) { ++Num; if (!(D <= Max)) { Max = D; X = Row[0]; Z = Row[1]; T = Row[2]; } }
	};
}

int main(int Argc, char** Argv)
{
	if (Argc < 8) { std::fprintf(stderr, "引数が足りません\n"); return 2; }
	const std::vector<uint8_t> Hm = ReadAll(Argv[1]);
	const std::vector<uint8_t> Wb = ReadAll(Argv[6]);
	const std::vector<uint8_t> Rf = ReadAll(Argv[7]);
	BasouWaves::FHeight Height;
	if (!Height.Load(Hm.data(), Hm.size(), std::atoi(Argv[2]), std::atof(Argv[3]), std::atof(Argv[4]), std::atof(Argv[5]))) { std::fprintf(stderr, "heightmap.bin を読めません\n"); return 2; }
	BasouWaves::FWater Water;
	const char* Why = "";
	if (!Water.Load(Wb.data(), Wb.size(), Height, Why)) { std::fprintf(stderr, "water.bin を読めません: %s\n", Why); return 2; }

	// 途中で切れたファイルを渡しても、読み過ぎずに断ること
	for (const size_t Cut : { size_t{ 0 }, size_t{ 3 }, size_t{ 100 }, Wb.size() / 2, Wb.size() - 200000 })
	{
		const std::vector<uint8_t> Part(Wb.begin(), Wb.begin() + static_cast<std::ptrdiff_t>(Cut));
		BasouWaves::FWater Bad;
		if (Bad.Load(Part.data(), Part.size(), Height, Why)) { std::fprintf(stderr, "切れたファイル(%zu)を読めたことにしています\n", Cut); return 1; }
		BasouWaves::FPoint P;
		if (Bad.At(0.0, 400.0, P) || Bad.FlowAt(0.0, 400.0, P)) { std::fprintf(stderr, "読めていないのに水があると答えました\n"); return 1; }
	}

	const double* D = reinterpret_cast<const double*>(Rf.data());
	const int Fields = static_cast<int>(D[0]);
	const long Num = static_cast<long>(D[1]);
	if (Fields != 17 || Rf.size() != (2 + static_cast<size_t>(Num) * 17) * 8) { std::fprintf(stderr, "答えのファイルの形が違います\n"); return 2; }

	FWorst Ground{ "地面の高さ(m)" }, Surface{ "水面の高さ(m)" }, Sea{ "海の波の高さ(m)" }, River{ "川の水面の高さ(m)" }, RiverFlow{ "川の流速(割合)" }, SeaFlow{ "海の流速(割合)" }, Crest{ "波の位相" }, Mix{ "泡・河口の混ざり" }, Phase{ "位相" };
	long KindWrong = 0;
	long HaveWrong = 0;
	long Kinds[3] = {};
	double Last = -1.0;
	// 遅い流れでの割合は意味が薄いので、0.05m/s までは同じ物さしで見る
	auto Ratio = [](double U, double V, double Ru, double Rv) { return std::hypot(U - Ru, V - Rv) / BasouWaves::Larger(0.05, std::hypot(Ru, Rv)); };
	for (long I = 0; I < Num; ++I)
	{
		const double* R = D + 2 + I * Fields;
		if (R[2] != Last) { Last = R[2]; Water.SetTime(Last); }
		Phase.Add(std::fabs(Water.Phases()[4] - R[16]), R);
		Ground.Add(std::fabs(Height.At(R[0], R[1]) - R[3]), R);

		BasouWaves::FPoint P;
		const bool bWet = Water.FlowAt(R[0], R[1], P);
		const int Kind = static_cast<int>(R[5]);
		++Kinds[Kind];
		if (static_cast<int>(P.Kind) != Kind || bWet != (Kind != 0)) { ++KindWrong; }
		else if (Kind != 0)
		{
			Surface.Add(std::fabs(P.Y - R[4]), R);
			(Kind == 1 ? RiverFlow : SeaFlow).Add(Ratio(P.U, P.V, R[6], R[7]), R);
		}

		double Y = 0.0;
		double C = 0.0;
		const bool bSea = Water.SeaAt(R[0], R[1], Y, C);
		if (bSea == std::isnan(R[8])) { ++HaveWrong; }
		else if (bSea) { Sea.Add(std::fabs(Y - R[8]), R); Crest.Add(std::fabs(C - R[9]), R); }

		BasouWaves::FRiverPoint Q;
		const bool bRiver = Water.RiverAt(R[0], R[1], Q);
		if (bRiver == std::isnan(R[10])) { ++HaveWrong; }
		else if (bRiver)
		{
			River.Add(std::fabs(Q.Y - R[10]), R);
			RiverFlow.Add(Ratio(Q.U, Q.V, R[11], R[12]), R);
			Mix.Add(std::fabs(Q.Sea - R[13]) + std::fabs(Q.Foam - R[14]) + std::fabs(Q.Fade - R[15]), R);
		}
	}

	std::printf("{\"samples\":%ld,\"dry\":%ld,\"river\":%ld,\"sea\":%ld,\"kindWrong\":%ld,\"haveWrong\":%ld,\"worst\":[", Num, Kinds[0], Kinds[1], Kinds[2], KindWrong, HaveWrong);
	const FWorst* All[] = { &Ground, &Surface, &Sea, &River, &RiverFlow, &SeaFlow, &Crest, &Mix, &Phase };
	for (size_t I = 0; I < sizeof(All) / sizeof(All[0]); ++I)
	{
		std::printf("%s{\"name\":\"%s\",\"max\":%.12g,\"n\":%ld,\"x\":%.3f,\"z\":%.3f,\"t\":%.3f}", I ? "," : "", All[I]->Name, All[I]->Max, All[I]->Num, All[I]->X, All[I]->Z, All[I]->T);
	}
	std::printf("]}\n");
	return 0;
}
