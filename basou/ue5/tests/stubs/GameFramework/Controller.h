// 自動生成（tests/gen_stubs.py）。UE5.9公式APIページの宣言を写した、構文検査専用の偽ヘッダー
#pragma once
#include "CoreMinimal.h"
#include "EngineEnums.h"
#include "AI/Navigation/NavigationTypes.h"
#include "GameFramework/Actor.h"
class ACharacter;
class APawn;

class AController : public AActor
{
public:
	using Super = AActor;
public:
	AController(const FObjectInitializer&);
	TObjectPtr< APawn > GetPawn() const;
	template <class T> T * GetPawn() const;
	virtual FRotator GetControlRotation() const;
	virtual void SetControlRotation(const FRotator& NewRotation);
	virtual void Reset();
	virtual const FNavAgentProperties & GetNavAgentPropertiesRef() const;
	AController();
	static UClass* StaticClass();
protected:
	TObjectPtr< ACharacter > Character;
	TObjectPtr< APawn > Pawn;
};
