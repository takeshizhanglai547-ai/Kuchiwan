#include "BasouBuildLibrary.h"
#include "Basou.h"
#include "Engine/StaticMesh.h"
#include "PhysicsEngine/BodySetup.h"
#include "PhysicsEngine/BoxElem.h"

static UBodySetup* BasouPrepareBody(UStaticMesh* Mesh)
{
	if (!Mesh) { return nullptr; }
	Mesh->Modify();
	if (!Mesh->GetBodySetup()) { Mesh->CreateBodySetup(); }
	UBodySetup* B = Mesh->GetBodySetup();
	if (B) { B->Modify(); B->RemoveSimpleCollision(); }
	return B;
}

static bool BasouFinishBody(UStaticMesh* Mesh, UBodySetup* B)
{
	B->InvalidatePhysicsData();
	B->CreatePhysicsMeshes();
	Mesh->MarkPackageDirty();
	return true;
}

bool UBasouBuildLibrary::SetBoxCollision(UStaticMesh* Mesh, const TArray<FVector>& Centers, const TArray<FVector>& HalfExtents, const TArray<float>& Yaws)
{
	if (Centers.Num() == 0 || Centers.Num() != HalfExtents.Num() || Centers.Num() != Yaws.Num()) { return false; }
	UBodySetup* B = BasouPrepareBody(Mesh);
	if (!B) { return false; }
	for (int32 I = 0; I < Centers.Num(); ++I)
	{
		FKBoxElem E;
		E.Center = Centers[I];
		E.Rotation = FRotator(0.f, Yaws[I], 0.f);
		E.X = static_cast<float>(FMath::Max(1.0, HalfExtents[I].X * 2.0));
		E.Y = static_cast<float>(FMath::Max(1.0, HalfExtents[I].Y * 2.0));
		E.Z = static_cast<float>(FMath::Max(1.0, HalfExtents[I].Z * 2.0));
		B->AggGeom.BoxElems.Add(E);
	}
	B->CollisionTraceFlag = CTF_UseSimpleAsComplex;
	return BasouFinishBody(Mesh, B);
}

bool UBasouBuildLibrary::SetMeshCollision(UStaticMesh* Mesh)
{
	UBodySetup* B = BasouPrepareBody(Mesh);
	if (!B) { return false; }
	B->CollisionTraceFlag = CTF_UseComplexAsSimple;
	return BasouFinishBody(Mesh, B);
}

bool UBasouBuildLibrary::ClearCollision(UStaticMesh* Mesh)
{
	UBodySetup* B = BasouPrepareBody(Mesh);
	if (!B) { return false; }
	// 箱が1つも無く、単純判定だけを使う設定 = 何にも当たらない
	B->CollisionTraceFlag = CTF_UseSimpleAsComplex;
	return BasouFinishBody(Mesh, B);
}

FVector UBasouBuildLibrary::GetMeshExtent(UStaticMesh* Mesh, FVector& OutCenter)
{
	OutCenter = FVector::ZeroVector;
	if (!Mesh) { return FVector::ZeroVector; }
	const FBox Bx = Mesh->GetBoundingBox();
	OutCenter = Bx.GetCenter();
	return Bx.GetExtent();
}
