// 自動生成（tests/gen_stubs.py）。UE5.9公式APIページの宣言を写した、構文検査専用の偽ヘッダー
#pragma once
#include "CoreMinimal.h"
#include "EngineEnums.h"

class FPaths
{
public:
	static FString ConvertRelativePathToFull(const FString& BasePath, const FString& InPath);
	static FString ConvertRelativePathToFull(const FString& BasePath, FString&& InPath);
	static FString ConvertRelativePathToFull(FString&& BasePath, const FString& InPath);
	static FString ConvertRelativePathToFull(FString&& BasePath, FString&& InPath);
	static FString ConvertRelativePathToFull(FString&& InPath);
	static FString ConvertRelativePathToFull(const FString& InPath);
	static bool FileExists(const FString& InPath);
	static FString ProjectContentDir();
	static void Split(const FString& InPath, FString& PathPart, FString& FilenamePart, FString& ExtensionPart);
	FPaths();
};
