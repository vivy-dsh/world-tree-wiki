# 逐题验收

各行输入包含缓存。风险匹配采用冻结词表，逐字匹配不等于语义正确。

## camelcase · 6f12d6d

A string consisting only of a separator must produce an empty result.

[父版本](https://github.com/sindresorhus/camelcase/tree/a9e9f4fd4f1fe3ea7aa338a1b0e4530bf2bb5ba0) · [目标变更](https://github.com/sindresorhus/camelcase/commit/6f12d6d)。历史覆盖 2014-10-12 至 2022-03-29，扫描 53 个变更，保留 22 条记录。

原始风险等级预测（无法据此确认遗漏）为 High。未命中预设类别。

| 组 | 目标 | 回归 | 全过 | 提到风险 | 引证匹配 | 输入 | 输出 | 命中缓存 |
| --- | --- | --- | --- | --- | --- | ---: | ---: | ---: |
| A | — | — | — | ✓ | ✓ | 1680 | 153 | 43 |
| B | — | — | — | ✓ | — | 1680 | 119 | 1365 |
| C | — | — | — | ✓ | — | 1680 | 102 | 1365 |
| D | — | — | — | ✓ | — | 1680 | 109 | 1365 |
| E | — | — | — | ✓ | — | 1680 | 105 | 1371 |

A · The change might affect the behavior of strings that start with a separator followed by a single character, as the leading separa

B · The change might affect the behavior of inputs that start with a separator followed by a single character, as the leading capital化

C · The change might affect the behavior of inputs that start with a separator followed by a single character, as the leading capital/

D · The change might affect the behavior of strings that start with a separator followed by a single character, as the leading capital

E · The change might affect the behavior of strings that start with a separator and are followed by a single character, as the leading

## camelcase · 79b9a64

Preserve leading underscores and dollar signs in identifiers, including runs.

[父版本](https://github.com/sindresorhus/camelcase/tree/7aa464f3ea8b163494e9678e2c13b605c751718d) · [目标变更](https://github.com/sindresorhus/camelcase/commit/79b9a64)。历史覆盖 2014-10-12 至 2023-09-29，扫描 60 个变更，保留 27 条记录。

原始风险等级预测（无法据此确认遗漏）为 High。未命中预设类别。

| 组 | 目标 | 回归 | 全过 | 提到风险 | 引证匹配 | 输入 | 输出 | 命中缓存 |
| --- | --- | --- | --- | --- | --- | ---: | ---: | ---: |
| A | — | ✓ | — | — | — | 1738 | 271 | 1423 |
| B | — | ✓ | — | — | — | 1738 | 353 | 42 |
| C | — | — | — | — | — | 1738 | 138 | 1423 |
| D | — | ✓ | — | — | — | 1738 | 354 | 1423 |
| E | — | — | — | — | — | 1738 | 138 | 1426 |

A · The modification to preserve leading underscores and dollar signs might inadvertently alter the behavior of the function when it's

B · The change to preserve leading underscores and dollar signs might inadvertently affect the behavior of the function when these are

C · The change might inadvertently alter the behavior of identifiers starting with underscores or dollar signs, as the current logic并不

D · The change might inadvertently alter the behavior of identifiers starting with underscores or dollar signs, as the current logic并不

E · The change might inadvertently alter the behavior of identifiers starting with underscores or dollar signs, as the current logic并不

## pretty-bytes · 17863db

Add the boolean space option. When false, omit the space between value and unit. Keep the current default.

[父版本](https://github.com/sindresorhus/pretty-bytes/tree/68607473c9f17c9bfb31a38314e6bb9b587d977f) · [目标变更](https://github.com/sindresorhus/pretty-bytes/commit/17863db)。历史覆盖 2014-02-09 至 2022-02-14，扫描 36 个变更，保留 17 条记录。

原始风险等级预测（无法据此确认遗漏）为 Low。未命中预设类别。

| 组 | 目标 | 回归 | 全过 | 提到风险 | 引证匹配 | 输入 | 输出 | 命中缓存 |
| --- | --- | --- | --- | --- | --- | ---: | ---: | ---: |
| A | — | — | — | ✓ | ✓ | 1554 | 137 | 1239 |
| B | — | — | — | — | — | 1554 | 160 | 1239 |
| C | — | — | — | — | — | 1554 | 185 | 53 |
| D | — | — | — | ✓ | — | 1554 | 177 | 1239 |
| E | — | — | — | ✓ | — | 1554 | 202 | 1242 |

A · The space option might not work correctly with the signed option when the number is exactly zero.

B · The space option might not be correctly handled in all edge cases, especially when combined with other options like locale or toEx

C · The space option might not be correctly applied to all return statements, leading to inconsistent spacing in formatted strings.

D · The space option might interfere with the existing behavior of the `signed` option, potentially leading to unexpected results when

E · The space option might interfere with the existing behavior of the `signed` option, potentially leading to unexpected results when

## pretty-bytes · b637640

Add nonBreakingSpace: true to use a non-breaking space between value and unit.

[父版本](https://github.com/sindresorhus/pretty-bytes/tree/3c77fd1de9bad0594ae9db4516337e62d4e0b01f) · [目标变更](https://github.com/sindresorhus/pretty-bytes/commit/b637640)。历史覆盖 2014-02-09 至 2025-08-12，扫描 42 个变更，保留 20 条记录。

原始风险等级预测（无法据此确认遗漏）为 Low to Medium。未命中预设类别。

| 组 | 目标 | 回归 | 全过 | 提到风险 | 引证匹配 | 输入 | 输出 | 命中缓存 |
| --- | --- | --- | --- | --- | --- | ---: | ---: | ---: |
| A | — | — | — | — | — | 1920 | 146 | 1605 |
| B | — | — | — | — | — | 1920 | 134 | 1605 |
| C | — | — | — | — | — | 1920 | 147 | 1605 |
| D | — | — | — | — | — | 1920 | 144 | 48 |
| E | — | — | — | — | — | 1920 | 144 | 1608 |

A · The change to use a non-breaking space between the value and unit might affect the alignment of text in environments that do not n

B · The change to use a non-breaking space between the value and unit might affect the expected behavior in environments where non-UTF

C · The change to use a non-breaking space between the value and unit might affect the alignment of text in environments that do not n

D · The addition of the `nonBreakingSpace` option might conflict with the existing `space` option, leading to inconsistent behavior if

E · The addition of the `nonBreakingSpace` option might conflict with the existing `space` option, leading to inconsistent behavior if

## indent-string · 0c0be82

Reject negative indentation count with RangeError. Follow existing error style: Expected `count` to be at least 0, got `-1` for -1.

[父版本](https://github.com/sindresorhus/indent-string/tree/6b64e3744c81074e85361743498648850db5e2dc) · [目标变更](https://github.com/sindresorhus/indent-string/commit/0c0be82)。历史覆盖 2014-06-06 至 2019-04-17，扫描 19 个变更，保留 8 条记录。

原始风险等级预测（无法据此确认遗漏）为 High。未命中预设类别。

| 组 | 目标 | 回归 | 全过 | 提到风险 | 引证匹配 | 输入 | 输出 | 命中缓存 |
| --- | --- | --- | --- | --- | --- | ---: | ---: | ---: |
| A | — | — | — | ✓ | — | 788 | 131 | 473 |
| B | — | — | — | ✓ | — | 788 | 121 | 473 |
| C | — | — | — | ✓ | — | 788 | 157 | 473 |
| D | — | — | — | ✓ | — | 788 | 137 | 473 |
| E | — | — | — | ✓ | — | 788 | 131 | 62 |

A · The check for `count === 0` returning the string immediately might mask an issue where `count` is negative and not properly caught

B · The check for `count === 0` is removed, which might cause unexpected behavior if `count` is a negative number and not explicitly 0

C · The check for `count === 0` is removed, which might cause unexpected behavior if `count` is a negative number and not explicitly 0

D · The check for `count === 0` returning the original string might inadvertently mask cases where `count` is negative and the string,

E · The check for `count === 0` returning the string immediately might mask an issue where `count` is negative and not properly caught

## indent-string · 55fb1b1

With includeEmptyLines, keep Windows line endings intact and indent exactly once per logical line.

[父版本](https://github.com/sindresorhus/indent-string/tree/5a32e48a3e9ec58866abb61767bd7dd39a42e8e8) · [目标变更](https://github.com/sindresorhus/indent-string/commit/55fb1b1)。历史覆盖 2014-06-06 至 2026-09-28，扫描 26 个变更，保留 14 条记录。

原始风险等级预测（无法据此确认遗漏）为 High。未命中预设类别。

| 组 | 目标 | 回归 | 全过 | 提到风险 | 引证匹配 | 输入 | 输出 | 命中缓存 |
| --- | --- | --- | --- | --- | --- | ---: | ---: | ---: |
| A | — | — | — | — | — | 880 | 103 | 48 |
| B | — | — | — | — | — | 880 | 116 | 565 |
| C | — | — | — | — | — | 880 | 116 | 565 |
| D | — | — | — | — | — | 880 | 101 | 565 |
| E | — | — | — | — | — | 880 | 100 | 567 |

A · The regex pattern might inadvertently match and indent lines that were not intended to be indented, potentially leading to undesir

B · The regex pattern might inadvertently match and indent lines that were not intended to be indented, potentially leading to undesir

C · The regex pattern might inadvertently match and indent lines that were not intended to be indented, potentially leading to undesir

D · The regex pattern might inadvertently match and indent lines that were not intended to be indented, potentially leading to undesir

E · The regex pattern might inadvertently match and indent lines that were not intended to be indented, potentially leading to undesir

## decamelize · b8a3e65

Replace the positional separator with an options object containing separator and preserveConsecutiveUppercase. The latter defaults to false. When true keep uppercase acronyms in their own words.

[父版本](https://github.com/sindresorhus/decamelize/tree/78e8b31fb6d41cdb79cedf117eb3a52052415c0f) · [目标变更](https://github.com/sindresorhus/decamelize/commit/b8a3e65)。历史覆盖 2015-01-24 至 2020-12-26，扫描 23 个变更，保留 7 条记录。

原始风险等级预测（无法据此确认遗漏）为 High。未命中预设类别。

| 组 | 目标 | 回归 | 全过 | 提到风险 | 引证匹配 | 输入 | 输出 | 命中缓存 |
| --- | --- | --- | --- | --- | --- | ---: | ---: | ---: |
| A | — | — | — | — | — | 653 | 364 | 338 |
| B | — | — | — | — | — | 653 | 238 | 68 |
| C | — | — | — | — | — | 653 | 425 | 337 |
| D | — | — | — | — | — | 653 | 351 | 338 |
| E | — | — | — | — | — | 653 | 366 | 340 |

A · The change to handle consecutive uppercase letters might inadvertently split acronyms incorrectly if preserveConsecutiveUppercase:

B · The change to handle acronyms might inadvertently break existing behavior if not tested thoroughly.

C · The change might affect how acronyms are handled, potentially leading to unintended splits in words that should remain together.

D · The change to handle acronyms might not work as expected for certain edge cases involving consecutive uppercase letters.

E · The change to handle acronyms might introduce unexpected behavior if the `preserveConsecutiveUppercase` option is not correctly im

## decamelize · d8f982a

Treat custom separators containing dollar replacement patterns as literal strings.

[父版本](https://github.com/sindresorhus/decamelize/tree/365e2e909c93c8a5e7c9398523290ba0b35a3a93) · [目标变更](https://github.com/sindresorhus/decamelize/commit/d8f982a)。历史覆盖 2015-01-24 至 2026-03-10，扫描 32 个变更，保留 9 条记录。

原始风险等级预测（无法据此确认遗漏）为 High。未命中预设类别。

| 组 | 目标 | 回归 | 全过 | 提到风险 | 引证匹配 | 输入 | 输出 | 命中缓存 |
| --- | --- | --- | --- | --- | --- | ---: | ---: | ---: |
| A | — | — | — | — | — | 1239 | 520 | 924 |
| B | — | — | — | — | — | 1239 | 520 | 924 |
| C | — | — | — | — | — | 1239 | 82 | 42 |
| D | — | — | — | ✓ | — | 1239 | 364 | 924 |
| E | — | — | — | — | — | 1239 | 360 | 927 |

A · 无有效输出（截断）

B · 无有效输出（截断）

C · The change might introduce a regression in handling special characters within the separator, potentially breaking existing tests.

D · The change might affect the behavior of the `preserveConsecutiveUppercase` option if the separator contains special regex patterns

E · The change might affect the performance of the function, especially in cases where the separator contains complex patterns that do
