using UnrealBuildTool;

public class Basou : ModuleRules
{
	public Basou(ReadOnlyTargetRules Target) : base(Target)
	{
		PCHUsage = PCHUsageMode.UseExplicitOrSharedPCHs;
		// 1ファイルずつ単独でビルドする（ヘッダーの入れ忘れや名前の衝突を分かりやすくするため）
		bUseUnity = false;

		PublicDependencyModuleNames.AddRange(new string[] {
			"Core", "CoreUObject", "Engine", "InputCore", "EnhancedInput", "PhysicsCore", "Json", "Slate", "SlateCore", "RenderCore", "RHI"
		});
	}
}
