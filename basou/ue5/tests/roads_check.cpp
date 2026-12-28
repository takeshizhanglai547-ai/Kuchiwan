// BasouRoads.h だけを組み立てて動かす。標準入力の道から網を作り、点と区間を書き出す（tests/test_roads.py が呼ぶ）
#include "BasouRoads.h"
#include <cstdio>

int main()
{
	int N = 0;
	if (std::scanf("%d", &N) != 1) { return 2; }
	std::vector<std::vector<BasouRoads::FPoint>> Lines(static_cast<size_t>(N));
	for (auto& L : Lines)
	{
		int K = 0;
		if (std::scanf("%d", &K) != 1) { return 2; }
		L.resize(static_cast<size_t>(K));
		for (auto& P : L) { if (std::scanf("%lf %lf %lf", &P.X, &P.Y, &P.Z) != 3) { return 2; } }
	}
	const BasouRoads::FNet Net = BasouRoads::Build(Lines);
	std::printf("%d %zu %zu\n", Net.Joints, Net.Nodes.size(), Net.Segs.size());
	for (const auto& P : Net.Nodes) { std::printf("%.6f %.6f\n", P.X, P.Z); }
	for (const auto& S : Net.Segs) { std::printf("%d %d %d\n", S.A, S.B, S.Line); }
	return 0;
}
