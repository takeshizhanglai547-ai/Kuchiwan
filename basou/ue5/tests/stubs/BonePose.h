#pragma once
#include "BoneContainer.h"
struct FCompactPose
{
	struct FRange { struct It { FCompactPoseBoneIndex operator*() const; It& operator++(); bool operator!=(const It&) const; }; It begin(); It end(); };
	void NormalizeRotations(); int32 GetNumBones() const; FRange ForEachBoneIndex() const; const FBoneContainer& GetBoneContainer() const;
	FTransform& operator[](const FCompactPoseBoneIndex&); const FTransform& operator[](const FCompactPoseBoneIndex&) const;
};
