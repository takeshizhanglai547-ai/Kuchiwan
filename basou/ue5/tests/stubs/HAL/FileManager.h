// 自動生成（tests/gen_stubs.py）。UE5.9公式APIページの宣言を写した、構文検査専用の偽ヘッダー
#pragma once
#include "CoreMinimal.h"
#include "EngineEnums.h"

class IFileManager
{
public:
	IFileManager();
	bool FileExists(const TCHAR* Filename);
	void FindFiles(TArray< FString >& FileNames, const TCHAR* Filename, bool Files, bool Directories);
	void FindFiles(TArray< FString >& FoundFiles, const TCHAR* Directory, const TCHAR* FileExtension);
	static IFileManager & Get();
};
