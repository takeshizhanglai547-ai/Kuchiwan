// 自動生成（tests/gen_stubs.py）。UE5.9公式APIページの宣言を写した、構文検査専用の偽ヘッダー
#pragma once
#include "CoreMinimal.h"
#include "EngineEnums.h"
struct FActiveSound;
struct FAudioDevice;
struct FSoundParseParameters;
struct FWaveInstance;
class UPTRINT;

class USoundBase : public UObject
{
public:
	using Super = UObject;
public:
	USoundBase(const FObjectInitializer&);
	float Priority;
	virtual void Parse(FAudioDevice* AudioDevice, const UPTRINT NodeWaveInstanceHash, FActiveSound& ActiveSound, const FSoundParseParameters& ParseParams, TArray< FWaveInstance* >& WaveInstances);
	USoundBase();
	static UClass* StaticClass();
};
