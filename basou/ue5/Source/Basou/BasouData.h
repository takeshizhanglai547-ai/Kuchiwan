#pragma once

#include "CoreMinimal.h"
#include "Subsystems/GameInstanceSubsystem.h"
#include "BasouJson.h"
#include "BasouWaves.h"
#include "BasouData.generated.h"

class UStaticMesh;
class USkeletalMesh;
class UAnimSequence;
class USoundBase;
class UTexture2D;
class UMaterialInterface;
class UMaterialParameterCollection;

struct FBasouPoi
{
	FName Id;
	FString Name;
	FString Kind;
	FString Icon;
	FVector Pos = FVector::ZeroVector;   // UE cm（高さは地面）
	double Heading = 0.0;                // ラジアン（ウェブ版と同じ定義）
};

/** data/vehicles.json の1台ぶん（単位はメートル・kg・km/h） */
struct FBasouVehicleDef
{
	FName Id;
	FString Name;
	FName Model;
	double Mass = 800.0;
	FVector Dims = FVector(1.5, 1.6, 3.4);   // 幅, 高さ, 長さ
	double WheelRadius = 0.3;
	double Track = 1.3;
	double WheelFrontZ = 1.0;
	double WheelRearZ = -1.0;
	double Accel = 4.5;
	double TopSpeedKmh = 90.0;
	double Grip = 1.0;
	double DriftGrip = 0.5;
	double SteerMaxDeg = 36.0;
	bool bTank = false;
	double TurnRate = 0.0;                   // ラジアン/秒
	double Clearance = 0.2;
	double Hp = 250.0;
	FString Style = TEXT("car");             // car / bike / horse
	FName Anim = TEXT("drive");
	TArray<FVector> Seats;                   // モデル座標（メートル、UEの軸に変換済み・cm）
	double CamDist = 5.6;
	double CamHeight = 2.1;
	double BoostAccel = 1.0;
	double BoostTop = 1.0;
	double BoostStamina = 0.0;
	double Offroad = 0.6;
	double Value = 100000.0;
	TArray<FLinearColor> Colors;
	bool IsBike() const { return Style != TEXT("car"); }
};

struct FBasouCombo { FName Clip; float Dur = 0.4f; float At = 0.15f; float Dmg = 12.f; float Force = 4.f; };

/** data/weapons.json の1つぶん */
struct FBasouWeaponDef
{
	FName Id;
	FString Name;
	int32 Slot = 1;
	FString Kind = TEXT("melee");            // melee / throw / gun / rocket
	FName Model;
	TArray<FBasouCombo> Combo;
	FName Clip = TEXT("throw");
	double Range = 1.5;
	double Arc = 95.0;
	double Dmg = 10.0;
	double Force = 4.0;
	double Cool = 0.5;
	double At = 0.2;
	double Speed = 20.0;
	double Spread = 0.0;
	double Radius = 0.0;
	double Stun = 0.0;
	int32 Pellets = 1;
	int32 Ammo = 0;
	int32 MaxAmmo = 0;
	int32 Mag = 0;
	double Reload = 0.0;
	bool bReturns = false;
	bool UsesAmmo() const { return MaxAmmo > 0; }
};

/** 建物の COL_ / DOOR_ / SEAT_ などを変換時に書き出した情報（Content/Data/ue_models.json） */
struct FBasouModelPart
{
	FString Name;       // 例: WHEEL_FL
	FName Asset;        // 例: SM_keitora__WHEEL_FL
	FVector Pos = FVector::ZeroVector;
};

/** 動き1つぶんの数値（Content/Data/ue_chars.json） */
struct FBasouClipMeta
{
	double Speed = 0.0;    // その動きが前へ進む速さ cm/s（基準の体格）
	float Stoop = 1.f;     // 腰の曲がりをどれだけ残すか
	bool bAbs = false;     // 腰の高さが座面基準の動き（座る・運転など）
};

/** 人物1人ぶんの体格 */
struct FBasouBodyMeta
{
	int32 Variants = 1;    // 服の色違いの数
	double Leg = 1.0;      // 基準の体格に対する脚の長さの比
	float Stoop = 0.f;     // 腰の曲がり（ラジアン）
	FVector GripPos = FVector::ZeroVector;
	FQuat GripRot = FQuat::Identity;
};

/** 水の種類 */
enum class EBasouWater : uint8
{
	Dry,
	River,
	Pool,      // 滝つぼ
	Sea,
	Paddy,     // 田んぼ
	Ditch      // 用水路（足音だけ。地面より低い所を流れる）
};

/** ある地点の水 */
struct FBasouWaterPoint
{
	EBasouWater Kind = EBasouWater::Dry;
	double Z = 0.0;                          // 水面の高さ（UE cm）
	FVector Flow = FVector::ZeroVector;      // 流れの速さ（cm/s）
	bool IsWet() const { return Kind != EBasouWater::Dry; }
};

/** 足音の種類 */
enum class EBasouStep : uint8 { Soft, Hard, Gravel, Wet };

/** 地表の種類ごとの性質 */
struct FBasouSurface
{
	FName Id = TEXT("dirt");
	double Grip = 0.68;                      // 摩擦（舗装路 = 1）
	double Drag = 0.05;                      // 走る抵抗（1秒で速さの何割を失うか）
	double Bump = 0.45;                      // 路面のがたつき 0..1
	EBasouStep Step = EBasouStep::Soft;
	bool bDust = true;                       // 走ると土ぼこりが立つ
};

/** 道の上の点 */
struct FBasouRoadPoint
{
	FVector Pos = FVector::ZeroVector;
	FVector Dir = FVector::ForwardVector;
	double Width = 400.0;
	double Dist = 1.0e9;
	int32 Edge = -1;
	double T = 0.0;
};

/** 道路網（roads.json）。交差点で自動的につなぐ */
struct FBasouRoadGraph
{
	struct FNode { FVector Pos = FVector::ZeroVector; TArray<int32> Edges; };
	struct FEdge { int32 A = 0; int32 B = 0; double Length = 0.0; double Width = 400.0; int32 Lanes = 1; FString Surface; FName RoadId; };
	TArray<FNode> Nodes;
	TArray<FEdge> Edges;

	void Build(const FBasouJson& Roads);
	bool IsEmpty() const { return Edges.Num() == 0; }
	FBasouRoadPoint Nearest(const FVector& P) const;
	/** A から B への道順（UE座標の点の列。両端を含む） */
	TArray<FVector> Path(const FVector& From, const FVector& To) const;
	/** 辺 EdgeIdx を抜けて Node に着いたときの、次の辺 */
	int32 NextEdge(int32 Node, int32 FromEdge, FRandomStream& Rng, double MinWidth) const;
	FVector EdgeDir(int32 EdgeIdx, bool bForward) const;
private:
	int32 AddNode(const FVector& P, double MergeDist);
	void AddEdge(int32 A, int32 B, double Width, int32 Lanes, const FString& Surface, FName RoadId);
};

/** 全データの入口。GetGameInstance()->GetSubsystem<UBasouData>() または UBasouData::Get(this) */
UCLASS()
class BASOU_API UBasouData : public UGameInstanceSubsystem
{
	GENERATED_BODY()
public:
	virtual void Initialize(FSubsystemCollectionBase& Collection) override;

	static UBasouData* Get(const UObject* WorldContext);

	FBasouJson World;
	FBasouJson Missions;
	FBasouJson Shops;
	FBasouJson Npcs;
	FBasouJson Activities;
	FBasouJson Models;

	TArray<FBasouPoi> Pois;
	TMap<FName, FBasouVehicleDef> Vehicles;
	TMap<FName, FBasouWeaponDef> Weapons;
	TArray<FName> WeaponOrder;
	FBasouRoadGraph Roads;
	FVector SpawnPos = FVector::ZeroVector;
	double SpawnHeading = 1.57;
	TArray<FVector> RailPoints;

	const FBasouPoi* FindPoi(FName Id) const;
	const FBasouVehicleDef* FindVehicle(FName Id) const { return Vehicles.Find(Id); }
	const FBasouWeaponDef* FindWeapon(FName Id) const { return Weapons.Find(Id); }

	/** 地面の高さ（UE cm）。heightmap.bin があれば、見えている三角形と同じ割り方で補間する。無ければ 0 */
	double GroundZ(double X, double Y) const;
	/** 村の地面の、中心から端までの長さ（UE cm） */
	double WorldHalf() const { return Ground.IsValid() ? Ground.Half() * 100.0 : 51200.0; }
	/** その場所の地表。地面より高い所（橋・床の上）なら、床の性質を返す */
	const FBasouSurface& SurfaceAt(const FVector& P) const;

	// ── 水（川4本・海・田んぼ・用水路）。計算は BasouWaves.h ──
	/** その場所の水面の高さ（UE cm）。水が無ければ false。海は波で上下し続ける */
	bool WaterHeight(const FVector& P, double& OutZ) const;
	/** 水の流れる速さ（cm/s）。水が無ければ 0 */
	FVector WaterFlow(const FVector& P) const;
	EBasouWater WaterKind(const FVector& P) const;
	/** 上の3つを1回で。bFlow = false なら流れを省く */
	FBasouWaterPoint WaterAt(const FVector& P, bool bFlow = true) const;
	/** 地面から水面までの深さ（cm）。乾いていれば 0。人や車を置いてよい場所かどうかの判断に使う */
	double WaterDepth(const FVector& P) const;
	/** 水の時計（秒）を合わせる。毎フレーム BasouWater が呼ぶ */
	void SetWaterTime(double Seconds) { Hydro.SetTime(Seconds); }
	const BasouWaves::FWater& GetHydro() const { return Hydro; }
	/** 実際の当たり判定に向けて線を落として、立てる高さを求める（床・橋にも対応） */
	FVector SnapToGround(const FVector& P, double Lift = 0.0) const;
	/** 場所の指定 {poi,f/front,s/side,dx,dz,h,turn} / {x,z} / [x,z] / "拠点id" をUE座標に直す */
	bool ResolvePlace(const FBasouJson& Spec, FVector& OutPos, double& OutHeading) const;
	/** npcs.json の台詞集から1つ選ぶ */
	FString RandomLine(const FBasouJson& Lines, const TCHAR* Key, FRandomStream& Rng) const;
	/** 道路のそばの安全な場所 */
	bool FindSpawnNear(const FVector& Center, double MinR, double MaxR, FRandomStream& Rng, FVector& Out) const;

	/** 取り込み済み素材。無ければ nullptr（1回だけ警告を出す） */
	UStaticMesh* LoadModel(FName ModelId);
	USkeletalMesh* LoadCharacter(FName Archetype);
	UAnimSequence* LoadClip(FName Clip);
	FBasouClipMeta ClipMeta(FName Clip) const;
	FBasouBodyMeta BodyMeta(FName Archetype) const;
	/** 動きを作ったときの骨組みの寸法（cm）。Z=0 なら情報なし */
	FVector AnimPelvis = FVector::ZeroVector;
	double AnimUp = 0.0;
	USoundBase* LoadSfx(FName Id);
	UTexture2D* LoadUiTexture(FName Id);
	UMaterialInterface* LoadMaterial(FName Id);
	/** 材質どうしで共有する数値の入れ物（/Game/Basou/<Id>） */
	UMaterialParameterCollection* LoadParameters(FName Id);
	/** Key: parts=形のある部品 points=目印（座席・灯りなど） */
	TArray<FBasouModelPart> ModelParts(FName ModelId, const FString& Prefix, const TCHAR* Key = TEXT("parts")) const;

	static FLinearColor ParseColor(const FString& Hex, const FLinearColor& Default);

private:
	void LoadAll();
	void LoadHeightmap(const FString& Dir);
	void LoadSurface(const FString& Dir);
	void LoadWater(const FString& Dir);
	void ParseVehicles(const FBasouJson& J);
	void ParseWeapons(const FBasouJson& J);
	void ParseChars(const FBasouJson& J);
	void WarnOnce(const FString& Key, const FString& Message);

	BasouWaves::FHeight Ground;
	BasouWaves::FWater Hydro;
	/** 地表の番号の升目と、番号 → 性質 */
	TArray<uint8> SurfaceCells;
	int32 SurfaceSize = 0;
	double SurfaceCell = 1.0;
	TArray<FBasouSurface> Surfaces;
	FBasouSurface FloorSurface;
	int32 PaddyIndex = INDEX_NONE;
	/** 田んぼ1枚。四すみ（データの座標 m）と水面の高さ */
	struct FPaddy { FVector2D Corner[4]; FVector2D Min; FVector2D Max; double Level = 0.0; };
	TArray<FPaddy> Paddies;
	/** 用水路の点。Across は水路を横切る向き */
	struct FDitchPoint { FVector2D Pos; FVector2D Across; };
	TArray<FDitchPoint> DitchPoints;
	/** 1m の升目 → いちばん近い用水路の点 */
	TMap<int32, int32> DitchCells;
	static int32 DitchKey(double X, double Z) { return FMath::FloorToInt32(X) * 4096 + FMath::FloorToInt32(Z); }
	const FDitchPoint* DitchAt(double X, double Z) const;
	const FPaddy* PaddyAt(double X, double Z) const;

	TSet<FString> Warned;

	/** 読み込んだ素材が片付けられないように持っておく */
	UPROPERTY() TMap<FString, TObjectPtr<UObject>> Cache;
	TMap<FName, FBasouClipMeta> Clips;
	TMap<FName, FBasouBodyMeta> Bodies;

	template <typename T> T* LoadCached(const FString& Path, const TCHAR* What)
	{
		if (const TObjectPtr<UObject>* Found = Cache.Find(Path)) { return Cast<T>(Found->Get()); }
		T* Obj = LoadObject<T>(nullptr, *Path, nullptr, LOAD_NoWarn | LOAD_Quiet);
		if (Obj) { Cache.Add(Path, Obj); }
		else { WarnOnce(Path, FString::Printf(TEXT("%s が見つかりません: %s（SETUP_WINDOWS.bat の取り込みが終わっているか確認してください）"), What, *Path)); }
		return Obj;
	}
};
