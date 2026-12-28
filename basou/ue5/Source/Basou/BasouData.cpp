#include "BasouData.h"
#include "Basou.h"
#include "BasouTypes.h"
#include "Animation/AnimSequence.h"
#include "Engine/GameInstance.h"
#include "Engine/HitResult.h"
#include "CollisionQueryParams.h"
#include "Engine/SkeletalMesh.h"
#include "Engine/StaticMesh.h"
#include "Engine/Texture2D.h"
#include "Engine/World.h"
#include "Materials/MaterialInterface.h"
#include "Materials/MaterialParameterCollection.h"
#include "Misc/FileHelper.h"
#include "Misc/Paths.h"
#include "Sound/SoundBase.h"

// ───────────────────────── 道路網 ─────────────────────────

int32 FBasouRoadGraph::AddNode(const FVector& P, double MergeDist)
{
	int32 Best = INDEX_NONE;
	double BestD = MergeDist;
	for (int32 I = 0; I < Nodes.Num(); ++I)
	{
		const double D = FVector::Dist2D(Nodes[I].Pos, P);
		if (D < BestD) { BestD = D; Best = I; }
	}
	if (Best != INDEX_NONE) { return Best; }
	FNode N;
	N.Pos = FVector(P.X, P.Y, 0.0);
	return Nodes.Add(N);
}

void FBasouRoadGraph::AddEdge(int32 A, int32 B, double Width, int32 Lanes, const FString& Surface, FName RoadId)
{
	if (A == B) { return; }
	FEdge E;
	E.A = A; E.B = B; E.Width = Width; E.Lanes = Lanes; E.Surface = Surface; E.RoadId = RoadId;
	E.Length = FVector::Dist2D(Nodes[A].Pos, Nodes[B].Pos);
	const int32 Idx = Edges.Add(E);
	Nodes[A].Edges.Add(Idx);
	Nodes[B].Edges.Add(Idx);
}

void FBasouRoadGraph::Build(const FBasouJson& Roads)
{
	Nodes.Reset();
	Edges.Reset();
	const double Snap = Roads.Num(TEXT("snap"), 8.0) * 100.0;

	struct FLine { TArray<FVector> Pts; double Width; int32 Lanes; FString Surface; FName Id; };
	TArray<FLine> Lines;
	for (const FBasouJson& R : Roads.Arr(TEXT("roads")))
	{
		FLine L;
		L.Width = R.Num(TEXT("width"), 4.0) * 100.0;
		L.Lanes = static_cast<int32>(R.Num(TEXT("lanes"), 1.0));
		L.Surface = R.Str(TEXT("surface"), TEXT("asphalt"));
		L.Id = FName(*R.Str(TEXT("id")));
		for (const FBasouJson& P : R.Arr(TEXT("points")))
		{
			const TArray<FBasouJson> C = P.AsArray();
			if (C.Num() >= 2) { L.Pts.Add(BasouMath::ToUE(C[0].AsNum(), 0.0, C[1].AsNum())); }
		}
		if (L.Pts.Num() >= 2) { Lines.Add(L); }
	}

	// 線分どうしの交点・端点のくっつきを、それぞれの線に頂点として差し込む
	auto InsertPoint = [Snap](TArray<FVector>& Pts, const FVector& P)
	{
		double Best = Snap;
		int32 At = INDEX_NONE;
		for (int32 I = 0; I + 1 < Pts.Num(); ++I)
		{
			const FVector C = FMath::ClosestPointOnSegment(P, Pts[I], Pts[I + 1]);
			const double D = FVector::Dist2D(C, P);
			if (D < Best) { Best = D; At = I; }
		}
		if (At == INDEX_NONE) { return; }
		if (FVector::Dist2D(Pts[At], P) < 100.0 || FVector::Dist2D(Pts[At + 1], P) < 100.0) { return; }
		Pts.Insert(P, At + 1);
	};
	for (int32 A = 0; A < Lines.Num(); ++A)
	{
		for (int32 B = 0; B < Lines.Num(); ++B)
		{
			if (A == B) { continue; }
			// Aの全頂点（端点を含む）が Bの線に近ければ、Bに同じ点を差し込む
			const TArray<FVector> Copy = Lines[A].Pts;
			for (const FVector& P : Copy) { InsertPoint(Lines[B].Pts, P); }
			if (B < A) { continue; }
			// 途中どうしの交差
			const TArray<FVector> Pa = Lines[A].Pts;
			const TArray<FVector> Pb = Lines[B].Pts;
			for (int32 I = 0; I + 1 < Pa.Num(); ++I)
			{
				for (int32 J = 0; J + 1 < Pb.Num(); ++J)
				{
					const FVector D1 = Pa[I + 1] - Pa[I];
					const FVector D2 = Pb[J + 1] - Pb[J];
					const double Den = D1.X * D2.Y - D1.Y * D2.X;
					if (FMath::Abs(Den) < 1.0) { continue; }
					const FVector Diff = Pb[J] - Pa[I];
					const double T = (Diff.X * D2.Y - Diff.Y * D2.X) / Den;
					const double U = (Diff.X * D1.Y - Diff.Y * D1.X) / Den;
					if (T > 0.0 && T < 1.0 && U > 0.0 && U < 1.0)
					{
						const FVector X = Pa[I] + D1 * T;
						InsertPoint(Lines[A].Pts, X);
						InsertPoint(Lines[B].Pts, X);
					}
				}
			}
		}
	}
	for (const FLine& L : Lines)
	{
		int32 Prev = AddNode(L.Pts[0], Snap);
		for (int32 I = 1; I < L.Pts.Num(); ++I)
		{
			const int32 Cur = AddNode(L.Pts[I], Snap);
			AddEdge(Prev, Cur, L.Width, L.Lanes, L.Surface, L.Id);
			Prev = Cur;
		}
	}
	UE_LOG(LogBasou, Log, TEXT("道路網: 交差点 %d / 区間 %d"), Nodes.Num(), Edges.Num());
}

FBasouRoadPoint FBasouRoadGraph::Nearest(const FVector& P) const
{
	FBasouRoadPoint Best;
	const FVector Flat(P.X, P.Y, 0.0);
	for (int32 I = 0; I < Edges.Num(); ++I)
	{
		const FEdge& E = Edges[I];
		const FVector A = Nodes[E.A].Pos;
		const FVector B = Nodes[E.B].Pos;
		const FVector C = FMath::ClosestPointOnSegment(Flat, A, B);
		const double D = FVector::Dist2D(C, Flat);
		if (D < Best.Dist)
		{
			Best.Dist = D;
			Best.Pos = C;
			Best.Dir = (B - A).GetSafeNormal2D();
			Best.Width = E.Width;
			Best.Edge = I;
			Best.T = E.Length > 1.0 ? FVector::Dist2D(A, C) / E.Length : 0.0;
		}
	}
	return Best;
}

FVector FBasouRoadGraph::EdgeDir(int32 EdgeIdx, bool bForward) const
{
	if (!Edges.IsValidIndex(EdgeIdx)) { return FVector::ForwardVector; }
	const FVector D = (Nodes[Edges[EdgeIdx].B].Pos - Nodes[Edges[EdgeIdx].A].Pos).GetSafeNormal2D();
	return bForward ? D : -D;
}

int32 FBasouRoadGraph::NextEdge(int32 Node, int32 FromEdge, FRandomStream& Rng, double MinWidth) const
{
	if (!Nodes.IsValidIndex(Node)) { return INDEX_NONE; }
	TArray<int32> Options;
	for (const int32 E : Nodes[Node].Edges)
	{
		if (E != FromEdge && Edges[E].Width >= MinWidth) { Options.Add(E); }
	}
	if (Options.Num() == 0) { return FromEdge; }   // 行き止まり: 引き返す
	return Options[Rng.RandRange(0, Options.Num() - 1)];
}

TArray<FVector> FBasouRoadGraph::Path(const FVector& From, const FVector& To) const
{
	TArray<FVector> Out;
	const FBasouRoadPoint Pa = Nearest(From);
	const FBasouRoadPoint Pb = Nearest(To);
	if (Pa.Edge < 0 || Pb.Edge < 0) { Out.Add(From); Out.Add(To); return Out; }
	Out.Add(From);
	Out.Add(Pa.Pos);
	if (Pa.Edge != Pb.Edge)
	{
		TArray<double> Dist;
		TArray<int32> Prev;
		TArray<bool> Done;
		Dist.Init(1.0e12, Nodes.Num());
		Prev.Init(INDEX_NONE, Nodes.Num());
		Done.Init(false, Nodes.Num());
		const FEdge& Ea = Edges[Pa.Edge];
		const FEdge& Eb = Edges[Pb.Edge];
		Dist[Ea.A] = FVector::Dist2D(Pa.Pos, Nodes[Ea.A].Pos);
		Dist[Ea.B] = FVector::Dist2D(Pa.Pos, Nodes[Ea.B].Pos);
		for (;;)
		{
			int32 U = INDEX_NONE;
			double Best = 1.0e11;
			for (int32 I = 0; I < Nodes.Num(); ++I)
			{
				if (!Done[I] && Dist[I] < Best) { Best = Dist[I]; U = I; }
			}
			if (U == INDEX_NONE) { break; }
			Done[U] = true;
			for (const int32 E : Nodes[U].Edges)
			{
				const int32 V = Edges[E].A == U ? Edges[E].B : Edges[E].A;
				const double Nd = Dist[U] + Edges[E].Length;
				if (Nd < Dist[V]) { Dist[V] = Nd; Prev[V] = U; }
			}
		}
		const double Da = Dist[Eb.A] + FVector::Dist2D(Pb.Pos, Nodes[Eb.A].Pos);
		const double Db = Dist[Eb.B] + FVector::Dist2D(Pb.Pos, Nodes[Eb.B].Pos);
		TArray<FVector> Rev;
		for (int32 N = Da < Db ? Eb.A : Eb.B; N != INDEX_NONE && Rev.Num() < Nodes.Num(); N = Prev[N]) { Rev.Add(Nodes[N].Pos); }
		for (int32 I = Rev.Num() - 1; I >= 0; --I) { Out.Add(Rev[I]); }
	}
	Out.Add(Pb.Pos);
	Out.Add(To);
	return Out;
}

// ───────────────────────── データ本体 ─────────────────────────

UBasouData* UBasouData::Get(const UObject* WorldContext)
{
	const UWorld* W = WorldContext ? WorldContext->GetWorld() : nullptr;
	UGameInstance* GI = W ? W->GetGameInstance() : nullptr;
	return GI ? GI->GetSubsystem<UBasouData>() : nullptr;
}

void UBasouData::Initialize(FSubsystemCollectionBase& Collection)
{
	Super::Initialize(Collection);
	LoadAll();
}

void UBasouData::WarnOnce(const FString& Key, const FString& Message)
{
	if (Warned.Contains(Key)) { return; }
	Warned.Add(Key);
	UE_LOG(LogBasou, Warning, TEXT("%s"), *Message);
}

void UBasouData::LoadAll()
{
	const FString Dir = FPaths::ProjectContentDir() / TEXT("Data");
	const FBasouJson PoiJson = FBasouJson::LoadFile(Dir / TEXT("pois.json"));
	World = FBasouJson::LoadFile(Dir / TEXT("world.json"));
	Missions = FBasouJson::LoadFile(Dir / TEXT("missions.json"));
	Shops = FBasouJson::LoadFile(Dir / TEXT("shops.json"));
	Npcs = FBasouJson::LoadFile(Dir / TEXT("npcs.json"));
	Activities = FBasouJson::LoadFile(Dir / TEXT("activities.json"));
	Models = FBasouJson::LoadFile(Dir / TEXT("ue_models.json"));
	ParseChars(FBasouJson::LoadFile(Dir / TEXT("ue_chars.json")));
	LoadHeightmap(Dir);
	LoadSurface(Dir);
	LoadWater(Dir);

	for (const FBasouJson& P : PoiJson.Arr(TEXT("pois")))
	{
		FBasouPoi Poi;
		Poi.Id = FName(*P.Str(TEXT("id")));
		Poi.Name = P.Str(TEXT("name"));
		Poi.Kind = P.Str(TEXT("kind"));
		Poi.Icon = P.Str(TEXT("icon"));
		Poi.Heading = P.Num(TEXT("heading"));
		Poi.Pos = BasouMath::ToUE(P.Num(TEXT("x")), 0.0, P.Num(TEXT("z")));
		Poi.Pos.Z = GroundZ(Poi.Pos.X, Poi.Pos.Y);
		Pois.Add(Poi);
	}
	const FBasouJson Spawn = PoiJson.Get(TEXT("spawn"));
	SpawnPos = BasouMath::ToUE(Spawn.Num(TEXT("x"), -52.0), 0.0, Spawn.Num(TEXT("z"), 46.0));
	SpawnPos.Z = GroundZ(SpawnPos.X, SpawnPos.Y);
	SpawnHeading = Spawn.Num(TEXT("heading"), 1.57);

	for (const FBasouJson& P : PoiJson.Get(TEXT("railway")).Arr(TEXT("points")))
	{
		const TArray<FBasouJson> C = P.AsArray();
		if (C.Num() >= 2) { RailPoints.Add(BasouMath::ToUE(C[0].AsNum(), 0.0, C[1].AsNum())); }
	}

	Roads.Build(FBasouJson::LoadFile(Dir / TEXT("roads.json")));
	ParseVehicles(FBasouJson::LoadFile(Dir / TEXT("vehicles.json")));
	ParseWeapons(FBasouJson::LoadFile(Dir / TEXT("weapons.json")));
	UE_LOG(LogBasou, Log, TEXT("データ読み込み: 拠点 %d / 乗り物 %d / 武器 %d / 任務 %d"),
		Pois.Num(), Vehicles.Num(), Weapons.Num(),
		(Missions.IsArray() ? Missions.AsArray() : Missions.Arr(TEXT("missions"))).Num());
}

void UBasouData::ParseChars(const FBasouJson& J)
{
	auto Vec = [](const TArray<FBasouJson>& A) { return A.Num() >= 3 ? FVector(A[0].AsNum(), A[1].AsNum(), A[2].AsNum()) : FVector::ZeroVector; };
	const FBasouJson A = J.Get(TEXT("anim"));
	const FVector P = Vec(A.Arr(TEXT("pelvis")));
	AnimPelvis = BasouMath::ToUE(P.X, P.Y, P.Z);
	AnimUp = A.Num(TEXT("up")) * 100.0;
	const FBasouJson C = A.Get(TEXT("clips"));
	for (const FString& Key : C.Keys())
	{
		const FBasouJson V = C.Get(*Key);
		FBasouClipMeta M;
		M.Speed = V.Num(TEXT("speed")) * 100.0;
		M.Stoop = static_cast<float>(V.Num(TEXT("stoop"), 1.0));
		M.bAbs = V.Bool(TEXT("abs"));
		Clips.Add(FName(*Key), M);
	}
	const FBasouJson B = J.Get(TEXT("chars"));
	for (const FString& Key : B.Keys())
	{
		const FBasouJson V = B.Get(*Key);
		FBasouBodyMeta M;
		M.Variants = FMath::Max(1, static_cast<int32>(V.Num(TEXT("variants"), 1.0)));
		M.Leg = V.Num(TEXT("k"), 1.0);
		M.Stoop = static_cast<float>(V.Num(TEXT("stoop")));
		const FBasouJson G = V.Get(TEXT("grip"));
		M.GripPos = Vec(G.Arr(TEXT("pos")));
		const TArray<FBasouJson> Q = G.Arr(TEXT("quat"));
		if (Q.Num() >= 4) { M.GripRot = FQuat(Q[0].AsNum(), Q[1].AsNum(), Q[2].AsNum(), Q[3].AsNum(1.0)); }
		Bodies.Add(FName(*Key), M);
	}
}

FBasouClipMeta UBasouData::ClipMeta(FName Clip) const
{
	const FBasouClipMeta* M = Clips.Find(Clip);
	return M ? *M : FBasouClipMeta();
}

FBasouBodyMeta UBasouData::BodyMeta(FName Archetype) const
{
	const FBasouBodyMeta* M = Bodies.Find(Archetype);
	return M ? *M : FBasouBodyMeta();
}

// ───────────────────────── 地面と水 ─────────────────────────

/** 地表の名前 → 性質。数値は Web版 src/player/rig.js（名前の読み替えは geom.js の SURF_API）に合わせ、
 *  新しい3種（砂浜・濡れた岩・礫）だけ、重い・滑る・がたつくの差を付けた */
static FBasouSurface BasouSurfaceOf(const FString& Name)
{
	struct FRow { const TCHAR* Id; double Grip; double Drag; double Bump; EBasouStep Step; bool bDust; };
	static const FRow Rows[] = {
		{ TEXT("asphalt"), 1.00, 0.00, 0.00, EBasouStep::Hard, false },
		{ TEXT("concrete"), 0.90, 0.00, 0.00, EBasouStep::Hard, false },
		{ TEXT("floor"), 0.90, 0.00, 0.00, EBasouStep::Hard, false },
		{ TEXT("rock"), 0.80, 0.05, 0.70, EBasouStep::Hard, false },
		{ TEXT("wetrock"), 0.60, 0.05, 0.70, EBasouStep::Hard, false },
		{ TEXT("gravel"), 0.62, 0.05, 0.50, EBasouStep::Gravel, true },
		{ TEXT("ballast"), 0.62, 0.05, 0.50, EBasouStep::Gravel, true },
		{ TEXT("pebble"), 0.60, 0.10, 0.60, EBasouStep::Gravel, false },
		{ TEXT("dirt"), 0.68, 0.05, 0.45, EBasouStep::Soft, true },
		{ TEXT("yard"), 0.68, 0.05, 0.45, EBasouStep::Soft, true },
		{ TEXT("track"), 0.68, 0.05, 0.45, EBasouStep::Soft, true },
		{ TEXT("mud"), 0.68, 0.05, 0.45, EBasouStep::Soft, false },
		{ TEXT("sand"), 0.62, 0.18, 0.30, EBasouStep::Soft, true },
		{ TEXT("grass"), 0.58, 0.16, 0.40, EBasouStep::Soft, false },
		{ TEXT("forest"), 0.58, 0.16, 0.40, EBasouStep::Soft, false },
		{ TEXT("field"), 0.55, 0.42, 0.80, EBasouStep::Soft, true },
		{ TEXT("paddy"), 0.45, 1.00, 0.50, EBasouStep::Wet, false },
		{ TEXT("water"), 0.35, 1.40, 0.00, EBasouStep::Wet, false }
	};
	FBasouSurface Out;
	Out.Id = FName(*Name);
	for (const FRow& R : Rows)
	{
		if (Name == R.Id) { Out.Grip = R.Grip; Out.Drag = R.Drag; Out.Bump = R.Bump; Out.Step = R.Step; Out.bDust = R.bDust; break; }
	}
	return Out;   // 知らない名前は土と同じ
}

void UBasouData::LoadHeightmap(const FString& Dir)
{
	const FBasouJson H = World.Get(TEXT("heightmap"));
	TArray<uint8> Raw;
	if (!FFileHelper::LoadFileToArray(Raw, *(Dir / TEXT("heightmap.bin")))
		|| !Ground.Load(Raw.GetData(), static_cast<size_t>(Raw.Num()), static_cast<int32>(H.Num(TEXT("size"))), H.Num(TEXT("cell")), H.Num(TEXT("min")), H.Num(TEXT("max"))))
	{
		UE_LOG(LogBasou, Warning, TEXT("地形データ heightmap.bin が無いか、大きさが違います。平らな地面として扱います。"));
	}
}

void UBasouData::LoadSurface(const FString& Dir)
{
	FloorSurface = BasouSurfaceOf(TEXT("floor"));
	const FBasouJson S = World.Get(TEXT("surface"));
	SurfaceSize = static_cast<int32>(S.Num(TEXT("size")));
	if (SurfaceSize < 1 || !FFileHelper::LoadFileToArray(SurfaceCells, *(Dir / TEXT("surface.bin"))) || SurfaceCells.Num() < SurfaceSize * SurfaceSize)
	{
		UE_LOG(LogBasou, Warning, TEXT("地表の種類 surface.bin が無いか、大きさが違います。どこも土の道として扱います。"));
		SurfaceSize = 0;
	}
	else { SurfaceCell = WorldHalf() / 50.0 / SurfaceSize; }
	const FBasouJson Classes = S.Get(TEXT("classes"));
	for (const FString& Key : Classes.Keys())
	{
		const int32 Index = static_cast<int32>(Classes.Num(*Key, -1.0));
		if (Index < 0 || Index > 255) { continue; }
		while (Surfaces.Num() <= Index) { Surfaces.Add(FBasouSurface()); }
		Surfaces[Index] = BasouSurfaceOf(Key);
		if (Key == TEXT("paddy")) { PaddyIndex = Index; }
	}
	if (Surfaces.Num() == 0) { Surfaces.Add(FBasouSurface()); }
}

void UBasouData::LoadWater(const FString& Dir)
{
	// 川と海
	TArray<uint8> Raw;
	const char* Why = "missing";
	if (!Ground.IsValid() || !FFileHelper::LoadFileToArray(Raw, *(Dir / TEXT("water.bin"))) || !Hydro.Load(Raw.GetData(), static_cast<size_t>(Raw.Num()), Ground, Why))
	{
		UE_LOG(LogBasou, Warning, TEXT("水のデータ water.bin を読めませんでした（%s）。川と海では泳げず、流されもしません。"), *FString(Why));
	}
	SetWaterTime(0.0);

	// 田んぼ
	for (const FBasouJson& F : World.Arr(TEXT("fields")))
	{
		if (F.Str(TEXT("type")) != TEXT("paddy")) { continue; }
		const TArray<FBasouJson> Poly = F.Arr(TEXT("poly"));
		if (Poly.Num() != 4) { continue; }
		FPaddy P;
		P.Level = F.Num(TEXT("level"));
		P.Min = FVector2D(1.0e9, 1.0e9);
		P.Max = FVector2D(-1.0e9, -1.0e9);
		for (int32 I = 0; I < 4; ++I)
		{
			const TArray<FBasouJson> C = Poly[I].AsArray();
			P.Corner[I] = C.Num() >= 2 ? FVector2D(C[0].AsNum(), C[1].AsNum()) : FVector2D::ZeroVector;
			P.Min = FVector2D(FMath::Min(P.Min.X, P.Corner[I].X), FMath::Min(P.Min.Y, P.Corner[I].Y));
			P.Max = FVector2D(FMath::Max(P.Max.X, P.Corner[I].X), FMath::Max(P.Max.Y, P.Corner[I].Y));
		}
		Paddies.Add(P);
	}

	// 用水路
	for (const FBasouJson& Line : World.Arr(TEXT("ditches")))
	{
		TArray<FVector2D> Pts;
		for (const FBasouJson& Q : Line.AsArray())
		{
			const TArray<FBasouJson> C = Q.AsArray();
			if (C.Num() >= 2) { Pts.Add(FVector2D(C[0].AsNum(), C[1].AsNum())); }
		}
		for (int32 I = 0; I < Pts.Num() && Pts.Num() > 1; ++I)
		{
			const FVector2D Along = (Pts[FMath::Min(I + 1, Pts.Num() - 1)] - Pts[FMath::Max(I - 1, 0)]).GetSafeNormal();
			FDitchPoint D;
			D.Pos = Pts[I];
			D.Across = FVector2D(-Along.Y, Along.X);
			const int32 Index = DitchPoints.Add(D);
			for (int32 Dy = -1; Dy <= 1; ++Dy)
			{
				for (int32 Dx = -1; Dx <= 1; ++Dx)
				{
					const double Cx = FMath::FloorToDouble(D.Pos.X) + Dx + 0.5;
					const double Cy = FMath::FloorToDouble(D.Pos.Y) + Dy + 0.5;
					const FVector2D Mid(Cx, Cy);
					int32* Slot = DitchCells.Find(DitchKey(Cx, Cy));
					if (!Slot) { DitchCells.Add(DitchKey(Cx, Cy), Index); }
					else if ((Mid - D.Pos).SizeSquared() < (Mid - DitchPoints[*Slot].Pos).SizeSquared()) { *Slot = Index; }
				}
			}
		}
	}
	UE_LOG(LogBasou, Log, TEXT("水: 川 %d 本 / 海 %s / 田んぼ %d 枚 / 用水路の点 %d"), Hydro.GetRivers().Num(), Hydro.HasSea() ? TEXT("あり") : TEXT("なし"), Paddies.Num(), DitchPoints.Num());
}

double UBasouData::GroundZ(double X, double Y) const { return Ground.At(X / 100.0, Y / 100.0) * 100.0; }

const FBasouSurface& UBasouData::SurfaceAt(const FVector& P) const
{
	if (P.Z > GroundZ(P.X, P.Y) + 25.0) { return FloorSurface; }
	if (SurfaceSize < 1) { return Surfaces[0]; }
	const double Half = WorldHalf() / 100.0;
	const int32 Ix = FMath::Clamp(FMath::FloorToInt32((P.X / 100.0 + Half) / SurfaceCell), 0, SurfaceSize - 1);
	const int32 Iy = FMath::Clamp(FMath::FloorToInt32((P.Y / 100.0 + Half) / SurfaceCell), 0, SurfaceSize - 1);
	const int32 Index = SurfaceCells[Iy * SurfaceSize + Ix];
	return Surfaces.IsValidIndex(Index) ? Surfaces[Index] : Surfaces[0];
}

const UBasouData::FPaddy* UBasouData::PaddyAt(double X, double Z) const
{
	if (SurfaceSize < 1 || PaddyIndex < 0) { return nullptr; }
	const double Half = WorldHalf() / 100.0;
	const int32 Ix = FMath::FloorToInt32((X + Half) / SurfaceCell);
	const int32 Iy = FMath::FloorToInt32((Z + Half) / SurfaceCell);
	if (Ix < 0 || Iy < 0 || Ix >= SurfaceSize || Iy >= SurfaceSize || SurfaceCells[Iy * SurfaceSize + Ix] != PaddyIndex) { return nullptr; }
	for (const FPaddy& P : Paddies)
	{
		if (X < P.Min.X || X > P.Max.X || Z < P.Min.Y || Z > P.Max.Y) { continue; }
		// 四角の中か（4辺の同じ側にいるか）
		int32 Left = 0;
		int32 Right = 0;
		for (int32 I = 0; I < 4; ++I)
		{
			const FVector2D A = P.Corner[I];
			const FVector2D B = P.Corner[(I + 1) % 4];
			const double Side = (B.X - A.X) * (Z - A.Y) - (B.Y - A.Y) * (X - A.X);
			if (Side > 0.0) { ++Left; } else if (Side < 0.0) { ++Right; }
		}
		if (Left == 0 || Right == 0) { return &P; }
	}
	return nullptr;
}

const UBasouData::FDitchPoint* UBasouData::DitchAt(double X, double Z) const
{
	const int32* Index = DitchCells.Find(DitchKey(X, Z));
	if (!Index) { return nullptr; }
	const FDitchPoint& Q = DitchPoints[*Index];
	const double Dx = X - Q.Pos.X;
	const double Dz = Z - Q.Pos.Y;
	const bool bIn = FMath::Abs(Dx * Q.Across.X + Dz * Q.Across.Y) < 0.3 && FMath::Abs(Dx * Q.Across.Y - Dz * Q.Across.X) < 1.0;
	return bIn ? &Q : nullptr;
}

FBasouWaterPoint UBasouData::WaterAt(const FVector& P, bool bFlow) const
{
	FBasouWaterPoint Out;
	const double X = P.X / 100.0;
	const double Z = P.Y / 100.0;
	BasouWaves::FPoint W;
	if (bFlow ? Hydro.FlowAt(X, Z, W) : Hydro.At(X, Z, W))
	{
		Out.Kind = W.Kind == BasouWaves::EKind::Sea ? EBasouWater::Sea : EBasouWater::River;
		Out.Z = W.Y * 100.0;
		Out.Flow = FVector(W.U * 100.0, W.V * 100.0, 0.0);
		if (Out.Kind == EBasouWater::River)
		{
			// 高い滝のすぐ下は滝つぼ
			for (const BasouWaves::FFall& F : Hydro.GetRivers()[W.River.River].Falls)
			{
				if (F.Top - F.Bottom > 3.0 && FMath::Square(X - F.X) + FMath::Square(Z - F.Z) < 49.0) { Out.Kind = EBasouWater::Pool; break; }
			}
		}
		return Out;
	}
	if (const FPaddy* F = PaddyAt(X, Z))
	{
		Out.Kind = EBasouWater::Paddy;
		Out.Z = F->Level * 100.0;
	}
	else if (const FDitchPoint* Q = DitchAt(X, Z))
	{
		Out.Kind = EBasouWater::Ditch;
		Out.Z = Ground.At(Q->Pos.X, Q->Pos.Y) * 100.0 - 17.0;
		Out.Flow = FVector(-Q->Across.Y * 70.0, Q->Across.X * 70.0, 0.0);
	}
	return Out;
}

bool UBasouData::WaterHeight(const FVector& P, double& OutZ) const
{
	const FBasouWaterPoint W = WaterAt(P, false);
	if (W.IsWet()) { OutZ = W.Z; }
	return W.IsWet();
}

FVector UBasouData::WaterFlow(const FVector& P) const { return WaterAt(P).Flow; }
EBasouWater UBasouData::WaterKind(const FVector& P) const { return WaterAt(P, false).Kind; }

double UBasouData::WaterDepth(const FVector& P) const
{
	double Z = 0.0;
	return WaterHeight(P, Z) ? FMath::Max(0.0, Z - GroundZ(P.X, P.Y)) : 0.0;
}

FVector UBasouData::SnapToGround(const FVector& P, double Lift) const
{
	const double Base = GroundZ(P.X, P.Y);
	const UGameInstance* GI = GetGameInstance();
	const UWorld* W = GI ? GI->GetWorld() : nullptr;
	if (W)
	{
		FHitResult Hit;
		const FVector Start(P.X, P.Y, FMath::Max(Base, P.Z) + 150.0);
		const FVector End(P.X, P.Y, Base - 400.0);
		if (W->LineTraceSingleByObjectType(Hit, Start, End, FCollisionObjectQueryParams(ECC_WorldStatic), FCollisionQueryParams(FName(TEXT("BasouGround")), false)))
		{
			return FVector(P.X, P.Y, Hit.ImpactPoint.Z + Lift);
		}
	}
	return FVector(P.X, P.Y, Base + Lift);
}

bool UBasouData::ResolvePlace(const FBasouJson& Spec, FVector& OutPos, double& OutHeading) const
{
	FVector P = FVector::ZeroVector;
	double H = 0.0;
	bool bHasHeight = false;
	if (Spec.IsArray())
	{
		const TArray<FBasouJson> C = Spec.AsArray();
		if (C.Num() < 2) { return false; }
		P = BasouMath::ToUE(C[0].AsNum(), 0.0, C[1].AsNum());
	}
	else if (Spec.IsString() || Spec.Has(TEXT("poi")))
	{
		const FName Id(*(Spec.IsString() ? Spec.AsStr() : Spec.Str(TEXT("poi"))));
		const FBasouPoi* Poi = FindPoi(Id);
		if (!Poi) { return false; }
		P = Poi->Pos;
		H = Poi->Heading;
	}
	else if (Spec.Has(TEXT("x")) || Spec.Has(TEXT("z")))
	{
		P = BasouMath::ToUE(Spec.Num(TEXT("x")), 0.0, Spec.Num(TEXT("z")));
	}
	else { return false; }

	const double F = Spec.Num(TEXT("front"), Spec.Num(TEXT("f"), 0.0)) * 100.0;
	const double S = Spec.Num(TEXT("side"), Spec.Num(TEXT("s"), 0.0)) * 100.0;
	P.X += FMath::Sin(H) * F + FMath::Cos(H) * S + Spec.Num(TEXT("dx")) * 100.0;
	P.Y += FMath::Cos(H) * F - FMath::Sin(H) * S + Spec.Num(TEXT("dz")) * 100.0;
	if (Spec.Has(TEXT("h"))) { H = Spec.Num(TEXT("h")); }
	else { H += Spec.Num(TEXT("turn"), 0.0); }
	if (Spec.Has(TEXT("y"))) { P.Z = Spec.Num(TEXT("y")) * 100.0; bHasHeight = true; }
	// up は「地面から」の高さ。家の中では、床や家具ではなく土の高さから測る（Web版の resolvePos と同じ）
	const double Up = Spec.Num(TEXT("up"), 0.0) * 100.0;
	if (!bHasHeight) { P = Up != 0.0 ? FVector(P.X, P.Y, GroundZ(P.X, P.Y)) : SnapToGround(P); }
	OutPos = P + FVector(0.0, 0.0, Up);
	OutHeading = H;
	return true;
}

FString UBasouData::RandomLine(const FBasouJson& Lines, const TCHAR* Key, FRandomStream& Rng) const
{
	const TArray<FBasouJson> L = Lines.Arr(Key);
	return L.Num() > 0 ? L[Rng.RandRange(0, L.Num() - 1)].AsStr() : FString();
}

bool UBasouData::FindSpawnNear(const FVector& Center, double MinR, double MaxR, FRandomStream& Rng, FVector& Out) const
{
	for (int32 Try = 0; Try < 24; ++Try)
	{
		const double Ang = Rng.FRandRange(0.f, 360.f);
		const double R = Rng.FRandRange(static_cast<float>(MinR), static_cast<float>(MaxR));
		const FVector P = Center + BasouMath::YawDir(Ang) * R;
		const FBasouRoadPoint Road = Roads.Nearest(P);
		if (Road.Edge < 0) { return false; }
		const FVector Side(-Road.Dir.Y, Road.Dir.X, 0.0);
		const double Sign = Rng.FRand() < 0.5f ? -1.0 : 1.0;
		const FVector Q = Road.Pos + Side * Sign * (Road.Width * 0.5 + 60.0);
		const double D = FVector::Dist2D(Q, Center);
		const double Edge = WorldHalf() - 1200.0;
		if (D >= MinR * 0.8 && D <= MaxR * 1.2 && WaterDepth(Q) < 5.0 && FMath::Abs(Q.X) < Edge && FMath::Abs(Q.Y) < Edge)
		{
			Out = SnapToGround(Q);
			return true;
		}
	}
	return false;
}

const FBasouPoi* UBasouData::FindPoi(FName Id) const
{
	return Pois.FindByPredicate([Id](const FBasouPoi& P) { return P.Id == Id; });
}

FLinearColor UBasouData::ParseColor(const FString& Hex, const FLinearColor& Default)
{
	return Hex.Len() >= 6 ? FLinearColor(FColor::FromHex(Hex)) : Default;
}

void UBasouData::ParseVehicles(const FBasouJson& J)
{
	const FBasouJson Root = J.Has(TEXT("vehicles")) ? J.Get(TEXT("vehicles")) : J;
	for (const FString& Key : Root.Keys())
	{
		const FBasouJson V = Root.Get(*Key);
		if (!V.IsObject()) { continue; }
		FBasouVehicleDef D;
		D.Id = FName(*Key);
		D.Name = V.Str(TEXT("name"), Key);
		D.Model = FName(*V.Str(TEXT("model"), Key));
		D.Mass = V.Num(TEXT("mass"), D.Mass);
		const TArray<FBasouJson> Dims = V.Arr(TEXT("dims"));
		if (Dims.Num() >= 3) { D.Dims = FVector(Dims[0].AsNum(1.5), Dims[1].AsNum(1.6), Dims[2].AsNum(3.4)); }
		const FBasouJson W = V.Get(TEXT("wheels"));
		D.WheelRadius = W.Num(TEXT("radius"), D.WheelRadius);
		D.Track = W.Num(TEXT("track"), D.Dims.X * 0.85);
		const double Base = W.Num(TEXT("base"), D.Dims.Z * 0.6);
		D.WheelFrontZ = W.Num(TEXT("zf"), Base * 0.5);
		D.WheelRearZ = W.Num(TEXT("zr"), -Base * 0.5);
		D.Accel = V.Num(TEXT("accel"), D.Accel);
		D.TopSpeedKmh = V.Num(TEXT("topSpeed"), D.TopSpeedKmh);
		D.Grip = V.Num(TEXT("grip"), D.Grip);
		D.DriftGrip = V.Num(TEXT("driftGrip"), D.DriftGrip);
		D.SteerMaxDeg = V.Get(TEXT("steer")).IsNumber() ? V.Num(TEXT("steer")) : V.Get(TEXT("steer")).Num(TEXT("max"), D.SteerMaxDeg);
		D.TurnRate = V.Get(TEXT("steer")).Num(TEXT("turnRate"), 0.0);
		D.bTank = D.TurnRate > 0.0;
		D.Clearance = V.Num(TEXT("clearance"), D.Clearance);
		D.Hp = V.Num(TEXT("hp"), D.Hp);
		D.Style = V.Str(TEXT("style"), D.Style);
		D.Anim = FName(*V.Str(TEXT("anim"), TEXT("drive")));
		D.Offroad = V.Num(TEXT("offroad"), D.Offroad);
		D.Value = V.Num(TEXT("value"), D.Value);
		if (V.Get(TEXT("seats")).IsArray())
		{
			for (const FBasouJson& S : V.Arr(TEXT("seats")))
			{
				const TArray<FBasouJson> C = S.AsArray();
				if (C.Num() >= 3) { D.Seats.Add(BasouMath::ToUE(C[0].AsNum(), C[1].AsNum(), C[2].AsNum())); }
			}
		}
		if (D.Seats.Num() == 0) { D.Seats.Add(BasouMath::ToUE(0.0, D.Dims.Y * 0.4, 0.0)); }
		const FBasouJson Cam = V.Get(TEXT("camera"));
		D.CamDist = Cam.Num(TEXT("dist"), FMath::Max(3.0, D.Dims.Z * 1.6));
		D.CamHeight = Cam.Num(TEXT("height"), D.Dims.Y + 0.4);
		const FBasouJson Boost = V.Get(TEXT("boost"));
		D.BoostAccel = Boost.Num(TEXT("accel"), 1.0);
		D.BoostTop = Boost.Num(TEXT("top"), 1.0);
		D.BoostStamina = Boost.Num(TEXT("stamina"), 0.0);
		for (const FBasouJson& C : V.Arr(TEXT("colors"))) { D.Colors.Add(ParseColor(C.AsStr(), FLinearColor::White)); }
		Vehicles.Add(D.Id, D);
	}
}

void UBasouData::ParseWeapons(const FBasouJson& J)
{
	const FBasouJson Root = J.Has(TEXT("weapons")) ? J.Get(TEXT("weapons")) : J;
	for (const FString& Key : Root.Keys())
	{
		const FBasouJson V = Root.Get(*Key);
		if (!V.IsObject() || !V.Has(TEXT("kind"))) { continue; }
		FBasouWeaponDef D;
		D.Id = FName(*Key);
		D.Name = V.Str(TEXT("name"), Key);
		D.Slot = static_cast<int32>(V.Num(TEXT("slot"), 1.0));
		D.Kind = V.Str(TEXT("kind"), D.Kind);
		D.Model = FName(*V.Str(TEXT("model"), TEXT("None")));
		D.Clip = FName(*V.Str(TEXT("clip"), D.Kind == TEXT("throw") ? TEXT("throw") : TEXT("fire")));
		D.Range = V.Num(TEXT("range"), D.Range);
		D.Arc = V.Num(TEXT("arc"), D.Arc);
		D.Dmg = V.Num(TEXT("dmg"), D.Dmg);
		D.Force = V.Num(TEXT("force"), D.Force);
		D.Cool = V.Num(TEXT("cool"), D.Cool);
		D.At = V.Num(TEXT("at"), D.At);
		D.Speed = V.Num(TEXT("speed"), D.Speed);
		D.Spread = V.Num(TEXT("spread"), D.Spread);
		D.Radius = V.Num(TEXT("radius"), D.Radius);
		D.Stun = V.Num(TEXT("stun"), D.Stun);
		D.Pellets = static_cast<int32>(V.Num(TEXT("pellets"), 1.0));
		D.Ammo = static_cast<int32>(V.Num(TEXT("ammo"), 0.0));
		D.MaxAmmo = static_cast<int32>(V.Num(TEXT("max"), 0.0));
		D.Mag = static_cast<int32>(V.Num(TEXT("mag"), 0.0));
		D.Reload = V.Num(TEXT("reload"), 0.0);
		D.bReturns = V.Bool(TEXT("returns"));
		for (const FBasouJson& C : V.Arr(TEXT("combo")))
		{
			FBasouCombo Combo;
			Combo.Clip = FName(*C.Str(TEXT("clip"), TEXT("punch1")));
			Combo.Dur = static_cast<float>(C.Num(TEXT("dur"), 0.4));
			Combo.At = static_cast<float>(C.Num(TEXT("at"), 0.15));
			Combo.Dmg = static_cast<float>(C.Num(TEXT("dmg"), 12.0));
			Combo.Force = static_cast<float>(C.Num(TEXT("force"), 4.0));
			D.Combo.Add(Combo);
		}
		Weapons.Add(D.Id, D);
		WeaponOrder.Add(D.Id);
	}
	if (!Weapons.Contains(TEXT("fist")))
	{
		FBasouWeaponDef D;
		D.Id = TEXT("fist");
		D.Name = TEXT("素手");
		FBasouCombo A;
		A.Clip = TEXT("punch1");
		D.Combo.Add(A);
		Weapons.Add(D.Id, D);
		WeaponOrder.Insert(D.Id, 0);
	}
}

// ───────────────────────── 素材 ─────────────────────────

UStaticMesh* UBasouData::LoadModel(FName ModelId)
{
	if (ModelId.IsNone()) { return nullptr; }
	const FString N = ModelId.ToString();
	return LoadCached<UStaticMesh>(FString::Printf(TEXT("/Game/Basou/Models/SM_%s.SM_%s"), *N, *N), TEXT("モデル"));
}

USkeletalMesh* UBasouData::LoadCharacter(FName Archetype)
{
	const FString N = Archetype.ToString();
	return LoadCached<USkeletalMesh>(FString::Printf(TEXT("/Game/Basou/Chars/SK_%s.SK_%s"), *N, *N), TEXT("人物モデル"));
}

UAnimSequence* UBasouData::LoadClip(FName Clip)
{
	const FString N = Clip.ToString();
	return LoadCached<UAnimSequence>(FString::Printf(TEXT("/Game/Basou/Anims/A_%s.A_%s"), *N, *N), TEXT("動き"));
}

USoundBase* UBasouData::LoadSfx(FName Id)
{
	const FString N = Id.ToString();
	return LoadCached<USoundBase>(FString::Printf(TEXT("/Game/Basou/Audio/S_%s.S_%s"), *N, *N), TEXT("音"));
}

UTexture2D* UBasouData::LoadUiTexture(FName Id)
{
	const FString N = Id.ToString();
	return LoadCached<UTexture2D>(FString::Printf(TEXT("/Game/Basou/UI/T_%s.T_%s"), *N, *N), TEXT("画面用の絵"));
}

UMaterialInterface* UBasouData::LoadMaterial(FName Id)
{
	const FString N = Id.ToString();
	return LoadCached<UMaterialInterface>(FString::Printf(TEXT("/Game/Basou/Materials/%s.%s"), *N, *N), TEXT("マテリアル"));
}

UMaterialParameterCollection* UBasouData::LoadParameters(FName Id)
{
	const FString N = Id.ToString();
	return LoadCached<UMaterialParameterCollection>(FString::Printf(TEXT("/Game/Basou/%s.%s"), *N, *N), TEXT("材質の数値の入れ物"));
}

TArray<FBasouModelPart> UBasouData::ModelParts(FName ModelId, const FString& Prefix, const TCHAR* Key) const
{
	TArray<FBasouModelPart> Out;
	const FString Id = ModelId.ToString();
	for (const FBasouJson& P : Models.Get(TEXT("models")).Get(*Id).Arr(Key))
	{
		const FString Name = P.Str(TEXT("name"));
		if (!Name.StartsWith(Prefix)) { continue; }
		FBasouModelPart Part;
		Part.Name = Name;
		Part.Asset = FName(*P.Str(TEXT("asset"), TEXT("None")));
		const TArray<FBasouJson> C = P.Arr(TEXT("pos"));
		if (C.Num() >= 3) { Part.Pos = BasouMath::ToUE(C[0].AsNum(), C[1].AsNum(), C[2].AsNum()); }
		Out.Add(Part);
	}
	return Out;
}
