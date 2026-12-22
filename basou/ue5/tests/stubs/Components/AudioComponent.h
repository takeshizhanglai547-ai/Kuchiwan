// 自動生成（tests/gen_stubs.py）。UE5.9公式APIページの宣言を写した、構文検査専用の偽ヘッダー
#pragma once
#include "CoreMinimal.h"
#include "EngineEnums.h"
#include "Components/SceneComponent.h"
class USoundBase;

class UAudioComponent : public USceneComponent
{
public:
	using Super = USceneComponent;
public:
	UAudioComponent(const FObjectInitializer&);
	float Priority;
	TObjectPtr< USoundBase > Sound;
	void SetPitchMultiplier(float NewPitchMultiplier);
	void SetSound(USoundBase* NewSound);
	void SetVolumeMultiplier(float NewVolumeMultiplier);
	virtual void FadeOut(float FadeOutDuration, float FadeVolumeLevel, const EAudioFaderCurve FadeCurve = EAudioFaderCurve{});
	virtual void Play(float StartTime = float{});
	virtual void Stop();
	virtual void EndPlay(const EEndPlayReason::Type EndPlayReason);
	virtual USoundBase * GetSound() const;
	virtual bool IsPlaying() const;
	UAudioComponent();
	static UClass* StaticClass();
};
