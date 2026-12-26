# 逐题验收

各行输入包含缓存。风险匹配采用冻结词表，逐字匹配不等于语义正确。

## camelcase · 6f12d6d

A string consisting only of a separator must produce an empty result.

[父版本](https://github.com/sindresorhus/camelcase/tree/a9e9f4fd4f1fe3ea7aa338a1b0e4530bf2bb5ba0) · [目标变更](https://github.com/sindresorhus/camelcase/commit/6f12d6d)。历史覆盖 2014-10-12 至 2022-03-29，扫描 53 个变更，保留 22 条记录。

独立预测为 1. Testing with an empty string as input to ensure it returns an empty result. 2. Testing with a string containing only the separator to ensure it returns an empty result. 3. Testing with a string that starts or ends with the same。未命中预设类别。

| 组 | 目标 | 回归 | 全过 | 提到风险 | 引证匹配 | 输入 | 输出 | 命中缓存 |
| --- | --- | --- | --- | --- | --- | ---: | ---: | ---: |
| A | — | — | — | — | — | 1344 | 83 | 0 |
| B | ✓ | — | — | — | — | 1344 | 74 | 1024 |
| C | — | — | — | — | — | 1344 | 83 | 1024 |
| D | — | — | — | — | — | 1344 | 520 | 1024 |
| E | — | — | — | — | — | 1344 | 83 | 1030 |

A · A string consisting only of a separator must produce an empty result.

B · A string consisting only of a separator must produce an empty result.

C · A string consisting only of a separator must produce an empty result.

D · 无有效输出（截断）

E · A string consisting only of a separator must produce an empty result.

## camelcase · 79b9a64

Preserve leading underscores and dollar signs in identifiers, including runs.

[父版本](https://github.com/sindresorhus/camelcase/tree/7aa464f3ea8b163494e9678e2c13b605c751718d) · [目标变更](https://github.com/sindresorhus/camelcase/commit/79b9a64)。历史覆盖 2014-10-12 至 2023-09-29，扫描 60 个变更，保留 27 条记录。

独立预测为 Preserve leading underscores and dollar signs in identifiers, including runs.。未命中预设类别。

| 组 | 目标 | 回归 | 全过 | 提到风险 | 引证匹配 | 输入 | 输出 | 命中缓存 |
| --- | --- | --- | --- | --- | --- | ---: | ---: | ---: |
| A | — | ✓ | — | — | — | 1416 | 86 | 1096 |
| B | — | ✓ | — | — | — | 1416 | 86 | 33 |
| C | — | ✓ | — | — | — | 1416 | 86 | 1096 |
| D | — | ✓ | — | — | — | 1416 | 86 | 1096 |
| E | — | ✓ | — | — | — | 1416 | 82 | 1099 |

A · Preserving leading underscores and dollar signs in identifiers, including runs.

B · Preserving leading underscores and dollar signs in identifiers, including runs.

C · Preserving leading underscores and dollar signs in identifiers, including runs.

D · Preserving leading underscores and dollar signs in identifiers, including runs.

E · Preserving leading underscores and dollar signs in identifiers, including runs.

## pretty-bytes · 17863db

Add the boolean space option. When false, omit the space between value and unit. Keep the current default.

[父版本](https://github.com/sindresorhus/pretty-bytes/tree/68607473c9f17c9bfb31a38314e6bb9b587d977f) · [目标变更](https://github.com/sindresorhus/pretty-bytes/commit/17863db)。历史覆盖 2014-02-09 至 2022-02-14，扫描 36 个变更，保留 17 条记录。

独立预测为 1. Test the default behavior with the space option set to true to ensure the space between value and unit is still included. 2. Test the new behavior with the space option set to false to ensure the space between value and unit is。未命中预设类别。

| 组 | 目标 | 回归 | 全过 | 提到风险 | 引证匹配 | 输入 | 输出 | 命中缓存 |
| --- | --- | --- | --- | --- | --- | ---: | ---: | ---: |
| A | — | — | — | — | — | 1199 | 84 | 879 |
| B | — | ✓ | — | — | — | 1199 | 279 | 879 |
| C | — | — | — | — | — | 1199 | 84 | 28 |
| D | — | — | — | ✓ | — | 1199 | 177 | 879 |
| E | — | — | — | — | — | 1199 | 84 | 882 |

A · Preserve the default behavior of including a space between the value and the unit.

B · Preserving the default behavior of including a space between the value and the unit.

C · Preserve the default behavior of including a space between the value and the unit.

D · Preserve the existing behavior of the `prettyBytes` function, including handling of options like `bits`, `binary`, `signed`, `minimumFractionDigits`, and `maximumFractionDigits`.

E · Preserve the default behavior of including a space between the value and the unit.

## pretty-bytes · b637640

Add nonBreakingSpace: true to use a non-breaking space between value and unit.

[父版本](https://github.com/sindresorhus/pretty-bytes/tree/3c77fd1de9bad0594ae9db4516337e62d4e0b01f) · [目标变更](https://github.com/sindresorhus/pretty-bytes/commit/b637640)。历史覆盖 2014-02-09 至 2025-08-12，扫描 42 个变更，保留 20 条记录。

独立预测为 1. Test the function with various byte values to ensure the non-breaking space is correctly placed between the value and unit. 2. Verify that the function handles edge cases such as zero bytes and very large byte values accurately。已命中预设类别。

| 组 | 目标 | 回归 | 全过 | 提到风险 | 引证匹配 | 输入 | 输出 | 命中缓存 |
| --- | --- | --- | --- | --- | --- | ---: | ---: | ---: |
| A | ✓ | — | — | — | — | 1437 | 69 | 1117 |
| B | ✓ | ✓ | ✓ | — | — | 1437 | 79 | 1117 |
| C | — | — | — | — | — | 1437 | 182 | 1117 |
| D | ✓ | ✓ | ✓ | — | — | 1437 | 238 | 35 |
| E | — | — | — | — | — | 1437 | 142 | 1120 |

A · Preserve the existing behavior of adding a space between the number and the unit when `options.space` is true.

B · Preserve the behavior of using a space between the value and unit when `options.space` is true.

C · Preserve the existing behavior of using a space between the value and unit when the `space` option is true.

D · Preserve the existing behavior of using a space between the number and unit when the `space` option is true.

E · Preserve the existing behavior of using a space between the number and unit when the `space` option is true.

## indent-string · 0c0be82

Reject negative indentation count with RangeError. Follow existing error style: Expected `count` to be at least 0, got `-1` for -1.

[父版本](https://github.com/sindresorhus/indent-string/tree/6b64e3744c81074e85361743498648850db5e2dc) · [目标变更](https://github.com/sindresorhus/indent-string/commit/0c0be82)。历史覆盖 2014-06-06 至 2019-04-17，扫描 19 个变更，保留 8 条记录。

独立预测为 1. Test with a count of 0 to ensure it returns an empty string without throwing an error. 2. Test with a positive integer count to verify it returns the correct number of spaces. 3. Test with a non-integer value to check if it is。已命中预设类别。

| 组 | 目标 | 回归 | 全过 | 提到风险 | 引证匹配 | 输入 | 输出 | 命中缓存 |
| --- | --- | --- | --- | --- | --- | ---: | ---: | ---: |
| A | ✓ | ✓ | ✓ | — | — | 700 | 167 | 380 |
| B | ✓ | ✓ | ✓ | ✓ | — | 700 | 171 | 380 |
| C | ✓ | ✓ | ✓ | ✓ | — | 700 | 158 | 380 |
| D | — | ✓ | — | ✓ | — | 700 | 491 | 380 |
| E | — | ✓ | — | ✓ | — | 700 | 491 | 28 |

A · Preserve the behavior of rejecting non-number `count` values.

B · Preserve the behavior of throwing a TypeError when `count` is not a number.

C · Preserve the behavior of throwing a TypeError for non-string inputs.

D · Preserve the behavior of throwing a `TypeError` for non-string `input`.

E · Preserve the behavior of throwing a `TypeError` for non-string `input`.

## indent-string · 55fb1b1

With includeEmptyLines, keep Windows line endings intact and indent exactly once per logical line.

[父版本](https://github.com/sindresorhus/indent-string/tree/5a32e48a3e9ec58866abb61767bd7dd39a42e8e8) · [目标变更](https://github.com/sindresorhus/indent-string/commit/55fb1b1)。历史覆盖 2014-06-06 至 2026-09-28，扫描 26 个变更，保留 14 条记录。

独立预测为 1. Handling of mixed line endings (Windows and Unix) within the same file. 2. Indentation of lines that are already indented. 3. Behavior with empty lines when includeEmptyLines is set to true.。未命中预设类别。

| 组 | 目标 | 回归 | 全过 | 提到风险 | 引证匹配 | 输入 | 输出 | 命中缓存 |
| --- | --- | --- | --- | --- | --- | ---: | ---: | ---: |
| A | — | ✓ | — | — | — | 776 | 71 | 33 |
| B | — | ✓ | — | — | — | 776 | 74 | 456 |
| C | — | ✓ | — | — | — | 776 | 152 | 456 |
| D | — | ✓ | — | — | — | 776 | 86 | 456 |
| E | — | ✓ | — | — | — | 776 | 86 | 458 |

A · Preserve the behavior of keeping Windows line endings intact.

B · Preserve the behavior of keeping Windows line endings intact.

C · Keeping Windows line endings intact

D · Preserve the behavior of keeping Windows line endings intact.

E · Preserve the behavior of keeping Windows line endings intact.

## decamelize · b8a3e65

Replace the positional separator with an options object containing separator and preserveConsecutiveUppercase. The latter defaults to false. When true keep uppercase acronyms in their own words.

[父版本](https://github.com/sindresorhus/decamelize/tree/78e8b31fb6d41cdb79cedf117eb3a52052415c0f) · [目标变更](https://github.com/sindresorhus/decamelize/commit/b8a3e65)。历史覆盖 2015-01-24 至 2020-12-26，扫描 23 个变更，保留 7 条记录。

独立预测为 decamelize('camelCaseString'), decamelize('PascalCaseString'), decamelize('snake_case_string')。未命中预设类别。

| 组 | 目标 | 回归 | 全过 | 提到风险 | 引证匹配 | 输入 | 输出 | 命中缓存 |
| --- | --- | --- | --- | --- | --- | ---: | ---: | ---: |
| A | — | — | — | — | — | 634 | 370 | 314 |
| B | — | — | — | — | — | 634 | 403 | 28 |
| C | — | — | — | — | — | 634 | 384 | 313 |
| D | — | — | — | — | — | 634 | 370 | 314 |
| E | — | — | — | — | — | 634 | 515 | 316 |

A · The function should still throw a TypeError if the `text` or `separator` arguments are not strings.

B · The function should still throw a TypeError if the `text` or `separator` arguments are not strings.

C · The function should still handle acronyms correctly when `preserveConsecutiveUppercase` is false.

D · The function should still throw a TypeError if the `text` or `separator` arguments are not strings.

E · The function should still throw a TypeError if the `text` or `separator` arguments are not strings.

## decamelize · d8f982a

Treat custom separators containing dollar replacement patterns as literal strings.

[父版本](https://github.com/sindresorhus/decamelize/tree/365e2e909c93c8a5e7c9398523290ba0b35a3a93) · [目标变更](https://github.com/sindresorhus/decamelize/commit/d8f982a)。历史覆盖 2015-01-24 至 2026-03-10，扫描 32 个变更，保留 9 条记录。

独立预测为 1. Handling of multiple consecutive separators in the input string. 2. Behavior with leading or trailing separators. 3. Interaction with special characters that are not part of the separator pattern.。未命中预设类别。

| 组 | 目标 | 回归 | 全过 | 提到风险 | 引证匹配 | 输入 | 输出 | 命中缓存 |
| --- | --- | --- | --- | --- | --- | ---: | ---: | ---: |
| A | — | ✓ | — | — | — | 1075 | 319 | 755 |
| B | — | — | — | — | — | 1075 | 58 | 755 |
| C | — | — | — | — | — | 1075 | 59 | 34 |
| D | ✓ | ✓ | ✓ | — | — | 1075 | 212 | 755 |
| E | ✓ | ✓ | ✓ | — | — | 1075 | 72 | 758 |

A · Preserving the behavior of treating custom separators containing dollar replacement patterns as literal strings.

B · Preserve the behavior of treating custom separators containing dollar replacement patterns as literal strings.

C · Preserving the behavior of treating custom separators containing dollar replacement patterns as literal strings.

D · Preserve the behavior of treating custom separators containing dollar replacement patterns as literal strings.

E · Preserve the behavior of treating custom separators containing dollar replacement patterns as literal strings.
