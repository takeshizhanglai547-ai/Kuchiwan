// 構文検査だけに使う、ごく小さな「UEのふり」をするヘッダー（本物のエンジンではない）
#pragma once
#include <cstdint>
#include <cstddef>
#include <initializer_list>
#include <new>
#include <type_traits>
#include <utility>

using int8 = int8_t; using int16 = int16_t; using int32 = int32_t; using int64 = long long;
using uint8 = uint8_t; using uint16 = uint16_t; using uint32 = uint32_t; using uint64 = unsigned long long;
using TCHAR = wchar_t; using WIDECHAR = wchar_t; using ANSICHAR = char; using SIZE_T = size_t;
#define TEXT(x) L##x
#define BASOU_API
#define UPROPERTY(...)
#define UFUNCTION(...)
#define UCLASS(...)
#define USTRUCT(...)
#define UENUM(...)
#define UMETA(...)
#define UINTERFACE(...)
#define CASTCHECKED
#define PLATFORM_WINDOWS 1
#define WITH_EDITOR 1
#define ENABLE_DRAW_DEBUG 1
#define INDEX_NONE (-1)
#define UE_PI (3.1415926535897932f)
#define UE_TWO_PI (6.28318530717958647f)
#define UE_HALF_PI (1.57079632679f)
#define UE_DOUBLE_PI (3.141592653589793238462643383279502884197169399)
#define UE_DOUBLE_TWO_PI (6.283185307179586476925286766559)
#define UE_SMALL_NUMBER (1.e-8f)
#define UE_KINDA_SMALL_NUMBER (1.e-4f)
#define UE_ARRAY_COUNT(a) (sizeof(a) / sizeof((a)[0]))
#define check(x) ((void)(x))
#define ensure(x) (!!(x))
#define ensureMsgf(x, ...) (!!(x))
#define FORCEINLINE inline
#define UE_NODISCARD
#define BODY_MACRO_COMBINE_INNER(A,B,C,D) A##B##C##D
#define BODY_MACRO_COMBINE(A,B,C,D) BODY_MACRO_COMBINE_INNER(A,B,C,D)
#define GENERATED_BODY(...) BODY_MACRO_COMBINE(CURRENT_FILE_ID,_,__LINE__,_GENERATED_BODY)

class UObject; class UClass; class UWorld; class AActor; class UScriptStruct;
struct FName; class FString; class FText; class FObjectInitializer;
enum EForceInit { ForceInit, ForceInitToZero };
enum ENoInit { NoInit };
enum class EAllowShrinking : uint8 { No, Yes };
enum class EKeepOut : uint8 { X };

// ── 型の道具 ──
template <class T> std::remove_reference_t<T>&& MoveTemp(T&& V) noexcept
{
	static_assert(std::is_lvalue_reference_v<T>, "MoveTemp called on an rvalue");
	static_assert(!std::is_const_v<std::remove_reference_t<T>>, "MoveTemp called on a const object");
	return static_cast<std::remove_reference_t<T>&&>(V);
}
template <class T> T&& Forward(std::remove_reference_t<T>& V) noexcept { return static_cast<T&&>(V); }
template <class T> void Swap(T& A, T& B);

// ── 書式の検査（Printf の %d と引数の型の食い違いを見つける） ──
template <class T> consteval char BasouArgKind()
{
	using D = std::decay_t<T>;
	if constexpr (std::is_enum_v<D>) { return sizeof(D) == 8 ? 'l' : 'd'; }
	else if constexpr (std::is_floating_point_v<D>) { return 'f'; }
	else if constexpr (std::is_same_v<D, TCHAR>) { return 'c'; }
	else if constexpr (std::is_same_v<D, bool>) { return 'd'; }
	else if constexpr (std::is_integral_v<D>) { return sizeof(D) == 8 ? 'l' : 'd'; }
	else if constexpr (std::is_same_v<D, const TCHAR*> || std::is_same_v<D, TCHAR*>) { return 's'; }
	else if constexpr (std::is_pointer_v<D>) { return 'p'; }
	else { return 'X'; }
}
void BasouFormatError(const char*);
template <class... A> struct TCheckedFormatString
{
	const TCHAR* S;
	template <size_t N> consteval TCheckedFormatString(const TCHAR (&F)[N]) : S(F)
	{
		constexpr char K[] = { BasouArgKind<A>()..., 0 };
		size_t I = 0; size_t C = 0;
		while (I + 1 < N)
		{
			if (F[I] != L'%') { ++I; continue; }
			++I;
			if (F[I] == L'%') { ++I; continue; }
			while ((F[I] >= L'0' && F[I] <= L'9') || F[I] == L'.' || F[I] == L'-' || F[I] == L'+' || F[I] == L' ') { ++I; }
			int Ll = 0;
			while (F[I] == L'l') { ++Ll; ++I; }
			if (C >= sizeof...(A)) { BasouFormatError("too few arguments"); }
			const char Kd = K[C++];
			const TCHAR T = F[I++];
			if (T == L'd' || T == L'u' || T == L'x' || T == L'i') { if (Kd != (Ll == 2 ? 'l' : 'd')) { BasouFormatError("integer width mismatch"); } }
			else if (T == L'f' || T == L'g') { if (Kd != 'f') { BasouFormatError("%f needs float"); } }
			else if (T == L's') { if (Kd != 's') { BasouFormatError("%s needs TCHAR*"); } }
			else if (T == L'c') { if (Kd != 'c') { BasouFormatError("%c needs TCHAR"); } }
			else { BasouFormatError("unknown specifier"); }
		}
		if (C != sizeof...(A)) { BasouFormatError("too many arguments"); }
	}
};

// ── 文字 ──
namespace ESearchCase { enum Type { CaseSensitive, IgnoreCase }; }
namespace ESearchDir { enum Type { FromStart, FromEnd }; }
template <class T, class A = void> class TArray;
class FStringView { public: FStringView(); FStringView(const TCHAR*); FStringView(const FString&); FStringView(const TCHAR*, int32); int32 Len() const; TCHAR operator[](int32) const; bool Equals(FStringView) const; };
class FString
{
public:
	FString(); FString(const FString&); FString(FString&&); FString(const TCHAR*); FString(const ANSICHAR*); FString& operator=(const FString&); FString& operator=(FString&&); FString& operator=(const TCHAR*);
	explicit FString(FStringView);
	const TCHAR* operator*() const; TCHAR& operator[](int32); const TCHAR& operator[](int32) const;
	FString& operator+=(const FString&); FString& operator+=(const TCHAR*); FString& operator+=(TCHAR);
	friend FString operator+(const FString&, const FString&); friend FString operator+(const FString&, const TCHAR*); friend FString operator+(const TCHAR*, const FString&);
	friend FString operator/(const FString&, const FString&); friend FString operator/(const FString&, const TCHAR*);
	bool operator==(const FString&) const; bool operator==(const TCHAR*) const; bool operator<(const FString&) const;
	bool IsEmpty() const; int32 Len() const; void Reset(int32 = 0); void Empty(int32 = 0); bool IsValidIndex(int32) const;
	FString& AppendChar(TCHAR); FString& Append(const FString&); FString& Append(const TCHAR*, int32);
	bool Contains(const TCHAR*, ESearchCase::Type = ESearchCase::IgnoreCase, ESearchDir::Type = ESearchDir::FromStart) const;
	bool Contains(const FString&, ESearchCase::Type = ESearchCase::IgnoreCase, ESearchDir::Type = ESearchDir::FromStart) const;
	int32 Find(const TCHAR*, ESearchCase::Type = ESearchCase::IgnoreCase, ESearchDir::Type = ESearchDir::FromStart, int32 = INDEX_NONE) const;
	int32 Find(const FString&, ESearchCase::Type = ESearchCase::IgnoreCase, ESearchDir::Type = ESearchDir::FromStart, int32 = INDEX_NONE) const;
	bool FindChar(TCHAR, int32&) const; void InsertAt(int32, TCHAR); void InsertAt(int32, const FString&);
	FString Left(int32) const; FString Right(int32) const; FString Mid(int32) const; FString Mid(int32, int32) const; FString LeftChop(int32) const; FString RightChop(int32) const;
	void RemoveAt(int32, EAllowShrinking = EAllowShrinking::Yes); void RemoveAt(int32, int32, EAllowShrinking = EAllowShrinking::Yes);
	FString Replace(const TCHAR*, const TCHAR*, ESearchCase::Type = ESearchCase::IgnoreCase) const;
	bool Split(const FString&, FString*, FString*) const; bool Split(const FString&, FString*, FString*, ESearchCase::Type, ESearchDir::Type = ESearchDir::FromStart) const;
	bool StartsWith(const TCHAR*, ESearchCase::Type = ESearchCase::IgnoreCase) const; bool StartsWith(const FString&, ESearchCase::Type = ESearchCase::IgnoreCase) const;
	bool EndsWith(const TCHAR*, ESearchCase::Type = ESearchCase::IgnoreCase) const;
	FString TrimStartAndEnd() const; FString ToUpper() const; FString ToLower() const; bool IsNumeric() const; bool Equals(const FString&, ESearchCase::Type = ESearchCase::CaseSensitive) const;
	int32 ParseIntoArray(TArray<FString>&, const TCHAR*, bool = true) const;
	static FString FromInt(int32); static FString ConstructFromPtrSize(const TCHAR*, int32);
	template <class... A> static FString Printf(TCheckedFormatString<std::type_identity_t<A>...> F, A... Args);
	template <class R> static FString Join(const R&, const TCHAR*);
};
struct FCString { static int32 Atoi(const TCHAR*); static float Atof(const TCHAR*); static int32 Strcmp(const TCHAR*, const TCHAR*); static int32 Stricmp(const TCHAR*, const TCHAR*); };
enum EName { NAME_None };
struct FName
{
	constexpr FName() {} FName(EName); FName(const TCHAR*); FName(const ANSICHAR*); FName(const TCHAR*, int32); explicit FName(FStringView);
	bool IsNone() const; FString ToString() const; bool operator==(FName) const; bool operator!=(FName) const; bool operator==(EName) const; bool operator!=(EName) const; bool operator==(const TCHAR*) const; bool operator!=(const TCHAR*) const; bool LexicalLess(const FName&) const; bool FastLess(const FName&) const;
};
class FText { public: FText(); static FText FromString(const FString&); static FText FromString(FString&&); static const FText& GetEmpty(); bool IsEmpty() const; const FString& ToString() const; };
uint32 GetTypeHash(const FName&); uint32 GetTypeHash(const FString&); uint32 GetTypeHash(int32); uint32 GetTypeHash(const void*); uint32 HashCombine(uint32, uint32);

// ── ログ ──
namespace ELogVerbosity { enum Type { Fatal, Error, Warning, Display, Log, Verbose, VeryVerbose, All }; }
template <class... A> void BasouLogCheck(TCheckedFormatString<std::type_identity_t<A>...> F, A... Args);
#define DECLARE_LOG_CATEGORY_EXTERN(N, D, C) extern struct FLogCategory##N { int X; } N
#define DEFINE_LOG_CATEGORY(N) FLogCategory##N N
#define UE_LOG(Cat, Verb, Fmt, ...) do { (void)Cat; (void)ELogVerbosity::Verb; BasouLogCheck(Fmt, ##__VA_ARGS__); } while (0)

// ── 入れ物 ──
template <class T> struct TObjectPtr;
template <class T, class A> class TArray
{
public:
	TArray(); TArray(std::initializer_list<T>); TArray(const TArray&); TArray(TArray&&); TArray& operator=(const TArray&); TArray& operator=(TArray&&); TArray& operator=(std::initializer_list<T>);
	template <class U> requires std::is_convertible_v<U, T> explicit TArray(const TArray<U>&);
	int32 Num() const; bool IsEmpty() const; bool IsValidIndex(int32) const; T& operator[](int32); const T& operator[](int32) const; T* GetData(); const T* GetData() const;
	int32 Add(const T&); int32 Add(T&&); int32 AddUnique(const T&); template <class... X> int32 Emplace(X&&...); int32 AddDefaulted(int32 = 1); T& AddDefaulted_GetRef(); T& Add_GetRef(const T&); int32 AddZeroed(int32 = 1);
	void Append(const TArray&); void Append(const T*, int32); void Append(std::initializer_list<T>); int32 Insert(const T&, int32); void Reset(int32 = 0); void Empty(int32 = 0); void Reserve(int32); void SetNum(int32, EAllowShrinking = EAllowShrinking::Yes); void SetNumUninitialized(int32, EAllowShrinking = EAllowShrinking::Yes); void SetNumZeroed(int32, EAllowShrinking = EAllowShrinking::Yes); void Init(const T&, int32);
	void RemoveAt(int32, EAllowShrinking = EAllowShrinking::Yes); void RemoveAt(int32, int32, EAllowShrinking = EAllowShrinking::Yes); void RemoveAtSwap(int32, EAllowShrinking = EAllowShrinking::Yes); int32 Remove(const T&); int32 RemoveSwap(const T&); template <class P> int32 RemoveAll(const P&); template <class P> int32 RemoveAllSwap(const P&);
	T& Last(int32 = 0); const T& Last(int32 = 0) const; T Pop(EAllowShrinking = EAllowShrinking::Yes); void Push(const T&);
	template <class C> bool Contains(const C&) const; template <class C> int32 Find(const C&) const; bool Find(const T&, int32&) const; template <class C> int32 IndexOfByKey(const C&) const; template <class P> int32 IndexOfByPredicate(P) const; template <class P> T* FindByPredicate(P); template <class P> const T* FindByPredicate(P) const; template <class P> bool ContainsByPredicate(P) const;
	void Sort(); template <class P> void Sort(const P&); template <class P> TArray FilterByPredicate(P) const;
	T* begin(); T* end(); const T* begin() const; const T* end() const;
	bool operator==(const TArray&) const;
};
template <class A, class B> struct TPair { A Key; B Value; };
template <class T> class TSet
{
public:
	TSet(); TSet(std::initializer_list<T>); TSet(const TSet&); TSet& operator=(const TSet&); explicit TSet(const TArray<T>&); void Add(const T&, bool* = nullptr); bool Contains(const T&) const; int32 Remove(const T&); int32 Num() const; void Reset(); void Empty(int32 = 0); void Append(const TArray<T>&); void Append(const TSet&); TArray<T> Array() const; bool IsEmpty() const;
	const T* begin() const; const T* end() const;
};
template <class K, class V> class TMap
{
public:
	TMap(); TMap(const TMap&); TMap(TMap&&); TMap(std::initializer_list<TPair<K, V>>); TMap& operator=(const TMap&); TMap& operator=(TMap&&);
	V& Add(const K&); V& Add(const K&, const V&); V& Add(const K&, V&&); template <class... X> V& Emplace(X&&...); V* Find(const K&); const V* Find(const K&) const; V FindRef(const K&) const; V& FindOrAdd(const K&); V& FindOrAdd(const K&, const V&); V& FindChecked(const K&); const V& FindChecked(const K&) const; V& operator[](const K&); const V& operator[](const K&) const; bool Contains(const K&) const; int32 Remove(const K&); int32 Num() const; bool IsEmpty() const; void Reset(); void Empty(int32 = 0); void Append(const TMap&);
	int32 GetKeys(TArray<K>&) const; void GenerateKeyArray(TArray<K>&) const; void GenerateValueArray(TArray<V>&) const; template <class P> void KeySort(const P&); template <class P> void ValueSort(const P&);
	TPair<K, V>* begin(); TPair<K, V>* end(); const TPair<K, V>* begin() const; const TPair<K, V>* end() const;
	struct TIt { TIt& operator++(); explicit operator bool() const; TPair<K, V>& operator*() const; TPair<K, V>* operator->() const; K& Key() const; V& Value() const; void RemoveCurrent(); }; TIt CreateIterator();
};
template <class T> class TFunction;
template <class R, class... A> class TFunction<R(A...)>
{
public:
	TFunction(); TFunction(std::nullptr_t); TFunction(const TFunction&); TFunction(TFunction&&); TFunction& operator=(const TFunction&); TFunction& operator=(TFunction&&); TFunction& operator=(std::nullptr_t);
	template <class F> requires (std::is_invocable_r_v<R, std::decay_t<F>&, A...> && !std::is_same_v<std::decay_t<F>, TFunction>) TFunction(F&&);
	R operator()(A...) const; explicit operator bool() const;
};
template <class T> class TFunctionRef;
template <class R, class... A> class TFunctionRef<R(A...)> { public: template <class F> requires std::is_invocable_r_v<R, F&, A...> TFunctionRef(F&&); R operator()(A...) const; };

// ── ポインタ ──
template <class T> class TSharedRef;
template <class T> class TSharedPtr
{
public:
	TSharedPtr(); TSharedPtr(std::nullptr_t); TSharedPtr(const TSharedPtr&); template <class U> requires std::is_convertible_v<U*, T*> TSharedPtr(const TSharedPtr<U>&); template <class U> requires std::is_convertible_v<U*, T*> TSharedPtr(const TSharedRef<U>&); TSharedPtr& operator=(const TSharedPtr&); TSharedPtr& operator=(std::nullptr_t);
	bool IsValid() const; T* Get() const; T* operator->() const; T& operator*() const requires (!std::is_void_v<T>); void Reset(); TSharedRef<T> ToSharedRef() const; explicit operator bool() const; bool operator==(const TSharedPtr&) const;
};
template <class T> class TSharedRef { public: TSharedRef(const TSharedRef&); template <class U> requires std::is_convertible_v<U*, T*> TSharedRef(const TSharedRef<U>&); T& Get() const; T* operator->() const; T& operator*() const; };
template <class T, class... A> TSharedRef<T> MakeShared(A&&... Args) { ::new (static_cast<void*>(nullptr)) T(static_cast<A&&>(Args)...); return *static_cast<TSharedRef<T>*>(nullptr); }
template <class T> TSharedRef<T> MakeShareable(T*);
template <class T> class TWeakPtr { public: TWeakPtr(); TWeakPtr(const TSharedPtr<T>&); TWeakPtr(const TSharedRef<T>&); TSharedPtr<T> Pin() const; bool IsValid() const; void Reset(); };
template <class T> class TUniquePtr
{
public:
	TUniquePtr(); TUniquePtr(std::nullptr_t); explicit TUniquePtr(T*); TUniquePtr(TUniquePtr&&); TUniquePtr(const TUniquePtr&) = delete; TUniquePtr& operator=(TUniquePtr&&); TUniquePtr& operator=(std::nullptr_t);
	~TUniquePtr() { static_assert(sizeof(T) > 0, "TUniquePtr of incomplete type"); }
	T* Get() const; T* operator->() const; T& operator*() const; void Reset(T* = nullptr); bool IsValid() const; explicit operator bool() const; T* Release();
};
template <class T, class... A> TUniquePtr<T> MakeUnique(A&&... Args) { return TUniquePtr<T>(new T(static_cast<A&&>(Args)...)); }
template <class T> struct TObjectPtr
{
	TObjectPtr(); TObjectPtr(std::nullptr_t); TObjectPtr(const TObjectPtr&); TObjectPtr(T*); template <class U> requires (!std::is_same_v<U, T> && std::is_convertible_v<U*, T*>) TObjectPtr(const TObjectPtr<U>&); template <class U> requires (!std::is_same_v<U, T> && std::is_convertible_v<U*, T*>) TObjectPtr(U*);
	TObjectPtr& operator=(const TObjectPtr&); TObjectPtr& operator=(T*); template <class U> requires (!std::is_same_v<U, T> && std::is_convertible_v<U*, T*>) TObjectPtr& operator=(const TObjectPtr<U>&); TObjectPtr& operator=(std::nullptr_t);
	operator T*() const; T* Get() const; T* operator->() const; T& operator*() const;
};
template <class T> struct TWeakObjectPtr
{
	TWeakObjectPtr(); TWeakObjectPtr(std::nullptr_t); TWeakObjectPtr(const TWeakObjectPtr&); TWeakObjectPtr& operator=(const TWeakObjectPtr&); template <class U> requires std::is_convertible_v<U*, T*> TWeakObjectPtr(U*); template <class U> requires std::is_convertible_v<U*, T*> TWeakObjectPtr(const TObjectPtr<U>&); template <class U> requires std::is_convertible_v<U*, T*> TWeakObjectPtr& operator=(U*);
	T* Get() const; bool IsValid() const; void Reset(); T* operator->() const; T& operator*() const; explicit operator bool() const; bool operator==(const TWeakObjectPtr&) const; bool operator==(const T*) const;
};
template <class T> uint32 GetTypeHash(const TWeakObjectPtr<T>&); template <class T> uint32 GetTypeHash(const TObjectPtr<T>&);
template <class T> class TSubclassOf { public: TSubclassOf(); TSubclassOf(UClass*); TSubclassOf(std::nullptr_t); template <class U> TSubclassOf(const TSubclassOf<U>&); UClass* Get() const; UClass* operator*() const; operator UClass*() const; UClass* operator->() const; };
template <class T> class TEnumAsByte { public: TEnumAsByte(); TEnumAsByte(T); operator T() const; T GetValue() const; };
template <class T> class TOptional { public: TOptional(); TOptional(const T&); bool IsSet() const; T& GetValue(); const T& GetValue() const; void Reset(); };

// ── 数学 ──
struct FVector2D; struct FRotator; struct FQuat; struct FMatrix;
struct FVector
{
	double X, Y, Z;
	FVector(); explicit constexpr FVector(double V) : X(V), Y(V), Z(V) {} constexpr FVector(double A, double B, double C) : X(A), Y(B), Z(C) {} FVector(EForceInit); explicit FVector(const FVector2D&, double); explicit FVector(const struct FLinearColor&);
	static const FVector ZeroVector, OneVector, UpVector, DownVector, ForwardVector, RightVector;
	FVector operator+(const FVector&) const; FVector operator-(const FVector&) const; FVector operator*(const FVector&) const; FVector operator/(const FVector&) const; FVector operator*(double) const; FVector operator/(double) const; FVector operator-() const; FVector operator^(const FVector&) const; double operator|(const FVector&) const;
	FVector& operator+=(const FVector&); FVector& operator-=(const FVector&); FVector& operator*=(double); FVector& operator*=(const FVector&); FVector& operator/=(double); bool operator==(const FVector&) const; bool operator!=(const FVector&) const;
	double Size() const; double Size2D() const; double SizeSquared() const; double SizeSquared2D() const; double Length() const; bool IsNearlyZero(double = 1e-4) const; bool IsZero() const; bool ContainsNaN() const; FVector GetSafeNormal(double = 1e-8) const; FVector GetSafeNormal2D(double = 1e-8) const; bool Normalize(double = 1e-8); FVector RotateAngleAxis(double, const FVector&) const; FRotator Rotation() const; FVector GetClampedToMaxSize(double) const; FVector GetClampedToMaxSize2D(double) const; FVector GetAbs() const; double GetMax() const; double GetMin() const; double GetAbsMax() const;
	static double Dist(const FVector&, const FVector&); static double Dist2D(const FVector&, const FVector&); static double DistSquared(const FVector&, const FVector&); static double DistSquared2D(const FVector&, const FVector&); static double DotProduct(const FVector&, const FVector&); static FVector CrossProduct(const FVector&, const FVector&); static FVector VectorPlaneProject(const FVector&, const FVector&);
	friend FVector operator*(double, const FVector&);
};
using FVector_NetQuantize = FVector; using FVector_NetQuantizeNormal = FVector;
class UDamageType; struct FInputModeDataBase {}; class APawn; class AController;
struct FVector4 { double X, Y, Z, W; FVector4(double = 0, double = 0, double = 0, double = 1); };
struct FVector2f { float X, Y; };
struct FVector2D
{
	double X, Y; FVector2D(); constexpr FVector2D(double A, double B) : X(A), Y(B) {} explicit FVector2D(double); explicit FVector2D(const FVector&); explicit FVector2D(const FVector2f&); static const FVector2D ZeroVector, UnitVector;
	FVector2D operator+(const FVector2D&) const; FVector2D operator-(const FVector2D&) const; FVector2D operator*(const FVector2D&) const; FVector2D operator*(double) const; FVector2D operator/(double) const; FVector2D operator-() const; FVector2D& operator+=(const FVector2D&); FVector2D& operator*=(double); double operator|(const FVector2D&) const; bool operator==(const FVector2D&) const;
	double Size() const; double SizeSquared() const; double Length() const; FVector2D GetSafeNormal(double = 1e-8) const; bool IsNearlyZero(double = 1e-4) const; static double Distance(const FVector2D&, const FVector2D&); FVector2D ClampAxes(double, double) const; friend FVector2D operator*(double, const FVector2D&);
};
struct FRotator
{
	double Pitch, Yaw, Roll; FRotator(); constexpr FRotator(double P, double Y, double R) : Pitch(P), Yaw(Y), Roll(R) {} explicit FRotator(double); explicit FRotator(const FQuat&); static const FRotator ZeroRotator;
	FRotator operator+(const FRotator&) const; FRotator operator-(const FRotator&) const; FRotator operator*(double) const; FRotator& operator+=(const FRotator&); bool operator==(const FRotator&) const; FVector Vector() const; FQuat Quaternion() const; FVector RotateVector(const FVector&) const; FVector UnrotateVector(const FVector&) const; FRotator GetNormalized() const; void Normalize(); bool IsNearlyZero(double = 1e-4) const;
	static double NormalizeAxis(double); static float NormalizeAxis(float); static double ClampAxis(double); static float ClampAxis(float);
};
struct FQuat
{
	double X, Y, Z, W; FQuat(); FQuat(double, double, double, double); FQuat(const FVector&, double); explicit FQuat(const FRotator&); static const FQuat Identity;
	FQuat operator*(const FQuat&) const; FVector operator*(const FVector&) const; FQuat& operator*=(const FQuat&); FVector RotateVector(const FVector&) const; FVector UnrotateVector(const FVector&) const; FRotator Rotator() const; FQuat Inverse() const; void Normalize(double = 1e-8); FQuat GetNormalized(double = 1e-8) const; FVector GetAxisX() const; FVector GetAxisY() const; FVector GetAxisZ() const; FVector GetForwardVector() const; FVector GetRightVector() const; FVector GetUpVector() const; static FQuat Slerp(const FQuat&, const FQuat&, double); static FQuat FindBetweenNormals(const FVector&, const FVector&); static FQuat FastLerp(const FQuat&, const FQuat&, double); static FQuat MakeFromEuler(const FVector&);
};
struct FTransform
{
	FTransform(); FTransform(const FQuat&); FTransform(const FRotator&); explicit FTransform(const FVector&); FTransform(const FQuat&, const FVector&, const FVector& = FVector::OneVector); FTransform(const FRotator&, const FVector&, const FVector& = FVector::OneVector); static const FTransform Identity;
	FTransform operator*(const FTransform&) const; FVector TransformPosition(const FVector&) const; FVector TransformVector(const FVector&) const; FVector TransformVectorNoScale(const FVector&) const; FVector InverseTransformPosition(const FVector&) const; FVector InverseTransformVector(const FVector&) const; FVector InverseTransformVectorNoScale(const FVector&) const; FTransform Inverse() const; FVector GetLocation() const; FVector GetTranslation() const; FQuat GetRotation() const; FVector GetScale3D() const; FRotator Rotator() const; void SetLocation(const FVector&); void SetTranslation(const FVector&); void SetRotation(const FQuat&); void SetScale3D(const FVector&); FTransform GetRelativeTransform(const FTransform&) const; void NormalizeRotation(); void BlendWith(const FTransform&, float); void Blend(const FTransform&, const FTransform&, float);
};
struct FMatrix { };
struct FPlane { };
struct FBox { FVector Min, Max; FBox(); explicit FBox(EForceInit); FBox(const FVector&, const FVector&); FVector GetCenter() const; FVector GetExtent() const; FVector GetSize() const; bool IsInside(const FVector&) const; FBox ExpandBy(double) const; FBox& operator+=(const FVector&); };
struct FBoxSphereBounds { FVector Origin, BoxExtent; double SphereRadius; FBox GetBox() const; };
struct FIntPoint { int32 X, Y; FIntPoint(); constexpr FIntPoint(int32 A, int32 B) : X(A), Y(B) {} static const FIntPoint ZeroValue; bool operator==(const FIntPoint&) const; bool operator!=(const FIntPoint&) const; FIntPoint operator+(const FIntPoint&) const; };
uint32 GetTypeHash(const FIntPoint&);
struct FColor { uint8 B, G, R, A; FColor(); FColor(uint8, uint8, uint8, uint8 = 255); static FColor FromHex(const FString&); static const FColor White, Black, Red, Green, Blue, Yellow; };
struct FLinearColor { float R, G, B, A; FLinearColor(); constexpr FLinearColor(float r, float g, float b, float a = 1.f) : R(r), G(g), B(b), A(a) {} FLinearColor(const FColor&); static const FLinearColor White, Black, Red, Green, Blue, Yellow, Gray, Transparent; FLinearColor operator*(float) const; FLinearColor operator*(const FLinearColor&) const; FLinearColor operator+(const FLinearColor&) const; bool operator==(const FLinearColor&) const; static FLinearColor FromSRGBColor(const FColor&); FColor ToFColor(bool) const; static FLinearColor LerpUsingHSV(const FLinearColor&, const FLinearColor&, float); static FLinearColor MakeFromHSV8(uint8, uint8, uint8); FLinearColor CopyWithNewOpacity(float) const; };
template <class A, class B> concept CFloatPair = std::is_floating_point_v<A> && std::is_floating_point_v<B>;
template <class... T> concept CArith = (std::is_arithmetic_v<T> && ...);
struct FMath
{
	template <class T> static constexpr T Max(T A, T B); template <class T> static constexpr T Min(T A, T B); template <class A, class B> requires (!std::is_same_v<A, B> && CFloatPair<A, B>) static constexpr double Max(A, B); template <class A, class B> requires (!std::is_same_v<A, B> && CFloatPair<A, B>) static constexpr double Min(A, B); template <class T> static constexpr T Max3(T, T, T); template <class T> static constexpr T Min3(T, T, T);
	template <class T> static constexpr T Clamp(T X, T A, T B); static constexpr double Clamp(double, double, double);
	template <class T> static constexpr T Abs(T); template <class T> static constexpr T Sign(T); template <class T> static constexpr T Square(T);
#define BF1(N) static float N(float); static double N(double)
	BF1(Sin); BF1(Cos); BF1(Tan); BF1(Asin); BF1(Acos); BF1(Atan); BF1(Sqrt); BF1(Exp); BF1(Loge); BF1(Frac); BF1(Fractional); BF1(FloorToFloat); static double FloorToDouble(double); BF1(CeilToFloat); BF1(RoundToFloat); BF1(InvSqrt);
	template <class T> static T Floor(T);
	static float Atan2(float, float); static double Atan2(double, double); static float Fmod(float, float); static double Fmod(double, double); static float Pow(float, float); static double Pow(double, double);
	static int32 RoundToInt(float); static int64 RoundToInt(double); static int32 FloorToInt(float); static int64 FloorToInt(double); static int32 CeilToInt(float); static int64 CeilToInt(double); static int64 RoundToInt64(double); static int64 FloorToInt64(double); static int32 RoundToInt32(float); static int32 RoundToInt32(double); static int32 FloorToInt32(float); static int32 FloorToInt32(double); static int32 CeilToInt32(float); static int32 CeilToInt32(double); static int32 TruncToInt(float); static int64 TruncToInt(double);
	template <class T, class U> static T Lerp(const T& A, const T& B, const U& Alpha); template <class T> static T SmoothStep(T, T, T); template <class T> static T InterpEaseInOut(const T&, const T&, float, float);
	static float RadiansToDegrees(float); static double RadiansToDegrees(double); static float DegreesToRadians(float); static double DegreesToRadians(double);
	template <class A, class B, class C, class D> requires CArith<A, B, C, D> static auto FInterpTo(A X, B Y, C Dt, D S) -> decltype(X * Y); template <class A, class B, class C, class D> requires CArith<A, B, C, D> static auto FInterpConstantTo(A X, B Y, C Dt, D S) -> decltype(X * Y);
	static FVector VInterpTo(const FVector&, const FVector&, float, float); static FVector VInterpConstantTo(const FVector&, const FVector&, float, float); static FRotator RInterpTo(const FRotator&, const FRotator&, float, float); static FRotator RInterpConstantTo(const FRotator&, const FRotator&, float, float); static FQuat QInterpTo(const FQuat&, const FQuat&, float, float); static FVector2D Vector2DInterpTo(const FVector2D&, const FVector2D&, float, float);
	static float FRand(); static float FRandRange(float, float); static double FRandRange(double, double); static int32 RandRange(int32, int32); static int32 Rand(); static FVector VRand(); static FVector VRandCone(const FVector&, float); static bool RandBool(); static float FixedTurn(float, float, float);
	static float UnwindDegrees(float); static double UnwindDegrees(double); static float FindDeltaAngleDegrees(float, float); static double FindDeltaAngleDegrees(double, double); static float UnwindRadians(float); static double UnwindRadians(double);
	static float GetMappedRangeValueClamped(const FVector2D&, const FVector2D&, float); static bool IsNearlyZero(double, double = 1e-8); static bool IsNearlyEqual(double, double, double = 1e-8); static bool IsFinite(double); static double PointDistToSegment(const FVector&, const FVector&, const FVector&); static FVector ClosestPointOnSegment(const FVector&, const FVector&, const FVector&); static bool IsWithin(double, double, double); static float PerlinNoise1D(float);
	template <class T> static constexpr T DivideAndRoundUp(T, T);
};
struct FRandomStream { FRandomStream(); FRandomStream(int32); void Initialize(int32); float FRand() const; float FRandRange(float, float) const; int32 RandRange(int32, int32) const; int32 RandHelper(int32) const; FVector VRand() const; FVector GetUnitVector() const; FVector VRandCone(const FVector&, float) const; void GenerateNewSeed(); };
struct FFrameTime {};

// ── UObject ──
class UObjectBase {};
class UObject : public UObjectBase
{
public:
	UObject(); virtual ~UObject(); static UClass* StaticClass(); UClass* GetClass() const; FName GetFName() const; FString GetName() const; FString GetPathName() const; UObject* GetOuter() const; uint32 GetUniqueID() const; virtual UWorld* GetWorld() const; virtual bool Modify(bool = true); bool MarkPackageDirty() const; template <class T> bool IsA() const; bool IsA(UClass*) const; void AddToRoot(); void RemoveFromRoot(); virtual void BeginDestroy();
	template <class T> T* CreateDefaultSubobject(FName, bool = false);
};
class UClass : public UObject { public: bool IsChildOf(const UClass*) const; template <class T> T* GetDefaultObject(bool = true) const; };
class FObjectInitializer { public: static FObjectInitializer& Get(); template <class T> const FObjectInitializer& SetDefaultSubobjectClass(FName) const; template <class R> R* CreateDefaultSubobject(UObject*, FName, bool = false) const; };
class FReferenceCollector;
bool IsValid(const UObject*);
template <class T, class F> T* Cast(F* From) { static_assert(sizeof(T) > 0, "Cast to incomplete type"); static_assert(std::is_base_of_v<UObject, T>, "Cast"); static_assert(sizeof(F) > 0, "Cast from incomplete type"); static_assert(std::is_base_of_v<UObject, F>); static_assert(!std::is_const_v<F> || std::is_const_v<T>, "Cast drops const"); return nullptr; }
template <class T, class F> requires (!std::is_const_v<T>) const T* Cast(const F* From);
template <class T, class F> auto Cast(const TObjectPtr<F>& From) -> decltype(Cast<T>(From.Get()));
template <class T, class F> T* Cast(const TWeakObjectPtr<F>& From);
template <class T, class F> T* CastChecked(F* From);
template <class T> T* NewObject(); template <class T> T* NewObject(UObject* Outer, FName Name = NAME_None); template <class T> T* NewObject(UObject* Outer, const UClass* C, FName Name = NAME_None);
template <class T> T* LoadObject(UObject*, const TCHAR*, const TCHAR* = nullptr, uint32 = 0); template <class T> const T* GetDefault(); UObject* GetTransientPackage();
template <class T> T* FindObject(UObject*, const TCHAR*);

// ── デリゲート ──
template <class... A> class TDynamicMulticast { public: template <class U> void BasouAdd(U*, void (U::*)(A...)); void Broadcast(A...) const; };
#define AddDynamic(Obj, Fn) BasouAdd(Obj, Fn)

struct FTickFunction { uint8 bCanEverTick : 1; uint8 bStartWithTickEnabled : 1; float TickInterval; uint8 bTickEvenWhenPaused : 1; };
struct FActorTickFunction : FTickFunction {}; struct FActorComponentTickFunction : FTickFunction {};
enum ELoadFlags : uint32 { LOAD_None = 0, LOAD_NoWarn = 2, LOAD_Quiet = 0x2000 };
template <class T> struct TIsPODType {}; template <class T> struct TStructOpsTypeTraitsBase2 {};
