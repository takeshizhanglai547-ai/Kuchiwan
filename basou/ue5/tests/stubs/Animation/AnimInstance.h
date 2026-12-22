// 自動生成（tests/gen_stubs.py）。UE5.9公式APIページの宣言を写した、構文検査専用の偽ヘッダー
#pragma once
#include "CoreMinimal.h"
#include "EngineEnums.h"
struct FAnimInstanceProxy;
class USkeleton;
class UWorld;

class UAnimInstance : public UObject
{
public:
	using Super = UObject;
public:
	UAnimInstance(const FObjectInitializer&);
	TObjectPtr< USkeleton > CurrentSkeleton;
	float GetDeltaSeconds() const;
	bool IsInitialized() const;
	virtual UWorld * GetWorld() const;
	virtual void NativeUpdateAnimation(float DeltaSeconds);
	UAnimInstance();
	static UClass* StaticClass();
protected:
	template <class T> T & GetProxyOnGameThread() const;
	virtual FAnimInstanceProxy * CreateAnimInstanceProxy();
	virtual void DestroyAnimInstanceProxy(FAnimInstanceProxy* InProxy);
};
