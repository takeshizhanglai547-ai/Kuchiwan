// 手書き。UE5.9公式APIページ（Core/TArrayView）の宣言のうち、使うものだけ
#pragma once
#include "CoreMinimal.h"
template <class T, class S = int32> struct TArrayView { TArrayView(); template <class O> TArrayView(O* InData, S InCount); S Num() const; };
template <class T> using TConstArrayView64 = TArrayView<const T, int64>;
