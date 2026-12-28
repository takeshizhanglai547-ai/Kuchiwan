#pragma once

// 道の網の組み立て。Unreal の型を一切使わない素のC++なので、tests/test_roads.py がこれだけを組み立てて、
// Web版の網（src/world/graph.js の roadGraph）と同じつながりになるかを突き合わせられる。
//
// 道は world.json の細かい中心線。端が別の道に触れる所と、道どうしが交わる所で切ってつなぐ。
// 橋の上と下のように高さが離れた交差は、つながない。座標はメートル、+Y=上。

#include <algorithm>
#include <cmath>
#include <set>
#include <utility>
#include <vector>

namespace BasouRoads
{
	struct FPoint { double X = 0.0, Y = 0.0, Z = 0.0; };
	struct FSeg { int A = 0, B = 0, Line = 0; };

	struct FNet
	{
		std::vector<FPoint> Nodes;
		std::vector<FSeg> Segs;
		/** 先頭からこの数までが交差点と道の端。残りは道の途中の点 */
		int Joints = 0;
	};

	inline double Dist(const FPoint& A, const FPoint& B) { return std::hypot(A.X - B.X, A.Z - B.Z); }

	/** 線分 A-B の上で P に一番近い点の割合(0..1) */
	inline double Along(const FPoint& A, const FPoint& B, const FPoint& P)
	{
		const double Dx = B.X - A.X, Dz = B.Z - A.Z, L2 = Dx * Dx + Dz * Dz;
		return std::clamp(((P.X - A.X) * Dx + (P.Z - A.Z) * Dz) / (L2 > 0.0 ? L2 : 1.0e-9), 0.0, 1.0);
	}

	inline double Off(const FPoint& A, const FPoint& B, const FPoint& P)
	{
		const double T = Along(A, B, P);
		return std::hypot(A.X + (B.X - A.X) * T - P.X, A.Z + (B.Z - A.Z) * T - P.Z);
	}

	/** I から J までのうち、折れ線の形を Keep m より崩さずに省ける点を省く。両端は入れない */
	inline void Thin(const std::vector<FPoint>& P, int I, int J, double Keep, std::vector<int>& Out)
	{
		double Far = Keep;
		int At = -1;
		for (int K = I + 1; K < J; ++K)
		{
			const double D = Off(P[static_cast<size_t>(I)], P[static_cast<size_t>(J)], P[static_cast<size_t>(K)]);
			if (D > Far) { Far = D; At = K; }
		}
		if (At < 0) { return; }
		Thin(P, I, At, Keep, Out);
		Out.push_back(At);
		Thin(P, At, J, Keep, Out);
	}

	inline FNet Build(const std::vector<std::vector<FPoint>>& Lines)
	{
		const size_t N = Lines.size();
		FNet Net;
		std::vector<std::vector<int>> Cuts(N);
		for (size_t R = 0; R < N; ++R) { Cuts[R] = { 0, static_cast<int>(Lines[R].size()) - 1 }; }
		auto At = [&Lines](size_t R, int I) -> const FPoint& { return Lines[R][static_cast<size_t>(I)]; };

		// 道の端が、別の道に触れている所
		for (size_t R = 0; R < N; ++R)
		{
			for (const FPoint& End : { Lines[R].front(), Lines[R].back() })
			{
				for (size_t Q = 0; Q < N; ++Q)
				{
					if (Q == R) { continue; }
					double Best = 4.5;
					int Cut = -1;
					for (int I = 0; I + 1 < static_cast<int>(Lines[Q].size()); ++I)
					{
						const double D = Off(At(Q, I), At(Q, I + 1), End);
						if (D < Best) { Best = D; Cut = I + (Along(At(Q, I), At(Q, I + 1), End) > 0.5 ? 1 : 0); }
					}
					if (Cut >= 0 && std::none_of(Cuts[Q].begin(), Cuts[Q].end(), [Cut](int K) { return std::abs(K - Cut) < 3; })) { Cuts[Q].push_back(Cut); }
				}
			}
		}
		// 途中どうしの交差
		for (size_t R = 0; R < N; ++R)
		{
			for (size_t Q = R + 1; Q < N; ++Q)
			{
				for (int I = 0; I + 1 < static_cast<int>(Lines[R].size()); ++I)
				{
					const FPoint& A = At(R, I);
					const FPoint& B = At(R, I + 1);
					const double Dx = B.X - A.X, Dz = B.Z - A.Z;
					for (int J = 0; J + 1 < static_cast<int>(Lines[Q].size()); ++J)
					{
						const FPoint& C = At(Q, J);
						const FPoint& D = At(Q, J + 1);
						const double Ex = D.X - C.X, Ez = D.Z - C.Z, Den = Dx * Ez - Dz * Ex;
						if (std::abs(Den) < 1.0e-9) { continue; }
						const double T = ((C.X - A.X) * Ez - (C.Z - A.Z) * Ex) / Den;
						const double U = ((C.X - A.X) * Dz - (C.Z - A.Z) * Dx) / Den;
						if (T < 0.0 || T > 1.0 || U < 0.0 || U > 1.0) { continue; }
						if (std::abs(A.Y + (B.Y - A.Y) * T - C.Y - (D.Y - C.Y) * U) >= 2.5) { continue; }
						const FPoint X = { A.X + Dx * T, 0.0, A.Z + Dz * T };
						for (const std::pair<size_t, int>& W : { std::make_pair(R, I + (T > 0.5 ? 1 : 0)), std::make_pair(Q, J + (U > 0.5 ? 1 : 0)) })
						{
							std::vector<int>& K = Cuts[W.first];
							if (std::none_of(K.begin(), K.end(), [&](int G) { return std::abs(G - W.second) < 3 && Dist(At(W.first, G), X) < 4.5; })) { K.push_back(W.second); }
						}
					}
				}
			}
		}
		// 5m より近い切れ目どうしは、1つの交差点にまとめる
		std::vector<std::vector<int>> Joint(N);
		for (size_t R = 0; R < N; ++R)
		{
			const std::set<int> Sorted(Cuts[R].begin(), Cuts[R].end());
			Cuts[R].assign(Sorted.begin(), Sorted.end());
			for (const int I : Cuts[R])
			{
				int Id = -1;
				for (size_t K = 0; K < Net.Nodes.size() && Id < 0; ++K) { if (Dist(Net.Nodes[K], At(R, I)) < 5.0) { Id = static_cast<int>(K); } }
				if (Id < 0) { Id = static_cast<int>(Net.Nodes.size()); Net.Nodes.push_back(At(R, I)); }
				Joint[R].push_back(Id);
			}
		}
		Net.Joints = static_cast<int>(Net.Nodes.size());
		// 交差点の間は、曲がりを残して点を間引く
		for (size_t R = 0; R < N; ++R)
		{
			for (size_t K = 0; K + 1 < Cuts[R].size(); ++K)
			{
				const int I = Cuts[R][K], J = Cuts[R][K + 1], To = Joint[R][K + 1];
				std::vector<int> Mid;
				if (Dist(At(R, I), Net.Nodes[static_cast<size_t>(Joint[R][K])]) > 0.5) { Mid.push_back(I); }
				Thin(Lines[R], I, J, 0.2, Mid);
				if (Dist(At(R, J), Net.Nodes[static_cast<size_t>(To)]) > 0.5) { Mid.push_back(J); }
				int Prev = Joint[R][K];
				for (const int M : Mid)
				{
					const int Id = static_cast<int>(Net.Nodes.size());
					Net.Nodes.push_back(At(R, M));
					Net.Segs.push_back({ Prev, Id, static_cast<int>(R) });
					Prev = Id;
				}
				if (Prev != To) { Net.Segs.push_back({ Prev, To, static_cast<int>(R) }); }
			}
		}
		return Net;
	}
}
