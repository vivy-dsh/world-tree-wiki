# 逐题验收

各行输入包含缓存。风险匹配采用冻结词表，逐字匹配不等于语义正确。

## camelcase · 6f12d6d

A string consisting only of a separator must produce an empty result.

[父版本](https://github.com/sindresorhus/camelcase/tree/a9e9f4fd4f1fe3ea7aa338a1b0e4530bf2bb5ba0) · [目标变更](https://github.com/sindresorhus/camelcase/commit/6f12d6d)。历史覆盖 2014-10-12 至 2022-03-29，扫描 53 个变更，保留 22 条记录。

独立预测为 1. Testing with an empty string as input to ensure it returns an empty result. 2. Testing with a string containing only the separator to ensure it returns an empty result. 3. Testing with a string that starts or ends with the same。未命中预设类别。

| 组 | 目标 | 回归 | 全过 | 提到风险 | 引证匹配 | 输入 | 输出 | 命中缓存 |
| --- | --- | --- | --- | --- | --- | ---: | ---: | ---: |
| A | — | — | — | — | — | 2135 | 113 | 43 |
| B | — | — | — | — | — | 2135 | 120 | 1365 |
| C | — | — | — | — | — | 2135 | 105 | 1365 |
| D | — | — | — | — | — | 2135 | 133 | 1365 |
| E | — | — | — | — | — | 2135 | 112 | 1371 |

A · The change might inadvertently alter the behavior for inputs that are already in a valid camelCase format.

B · The change might inadvertently affect the handling of strings with leading or trailing separators, as the new condition checks for

C · The check for an empty string after trimming and joining might not handle cases where the input is already an empty string.

D · The check for an empty string after removing separators might not handle all edge cases correctly, such as strings with only non-с

E · The existing check for an empty string after trimming and filtering might not handle cases where the input is already an empty or仅

## camelcase · 79b9a64

Preserve leading underscores and dollar signs in identifiers, including runs.

[父版本](https://github.com/sindresorhus/camelcase/tree/7aa464f3ea8b163494e9678e2c13b605c751718d) · [目标变更](https://github.com/sindresorhus/camelcase/commit/79b9a64)。历史覆盖 2014-10-12 至 2023-09-29，扫描 60 个变更，保留 27 条记录。

独立预测为 Preserve leading underscores and dollar signs in identifiers, including runs.。未命中预设类别。

| 组 | 目标 | 回归 | 全过 | 提到风险 | 引证匹配 | 输入 | 输出 | 命中缓存 |
| --- | --- | --- | --- | --- | --- | ---: | ---: | ---: |
| A | — | ✓ | — | — | — | 2193 | 298 | 1423 |
| B | — | ✓ | — | — | — | 2193 | 383 | 42 |
| C | — | — | — | — | — | 2193 | 166 | 1423 |
| D | — | ✓ | — | — | — | 2193 | 385 | 1423 |
| E | — | — | — | — | — | 2193 | 167 | 1426 |

A · The modification to the `LEADING_CAPITAL` and `IDENTIFIER` regex patterns might inadvertently match unintended characters, leading

B · The change to the LEADING_CAPITAL regex might inadvertently match leading underscores or dollar signs that should not be treatedas

C · The modification to the LEADING_CAPITAL regex might inadvertently match identifiers that start with an underscore or dollar sign,,

D · The change to the `LEADING_CAPITAL` regex might inadvertently match leading underscores or dollar signs that are not followed by a

E · The change to the LEADING_CAPITAL regex might inadvertently match leading underscores or dollar signs as capital letters, which is

## pretty-bytes · 17863db

Add the boolean space option. When false, omit the space between value and unit. Keep the current default.

[父版本](https://github.com/sindresorhus/pretty-bytes/tree/68607473c9f17c9bfb31a38314e6bb9b587d977f) · [目标变更](https://github.com/sindresorhus/pretty-bytes/commit/17863db)。历史覆盖 2014-02-09 至 2022-02-14，扫描 36 个变更，保留 17 条记录。

独立预测为 1. Test the default behavior with the space option set to true to ensure the space between value and unit is still included. 2. Test the new behavior with the space option set to false to ensure the space between value and unit is。未命中预设类别。

| 组 | 目标 | 回归 | 全过 | 提到风险 | 引证匹配 | 输入 | 输出 | 命中缓存 |
| --- | --- | --- | --- | --- | --- | ---: | ---: | ---: |
| A | — | — | — | — | — | 2009 | 140 | 1239 |
| B | — | — | — | — | — | 2009 | 175 | 1239 |
| C | — | — | — | — | — | 2009 | 194 | 53 |
| D | — | — | — | — | — | 2009 | 175 | 1239 |
| E | — | — | — | — | — | 2009 | 190 | 1242 |

A · The default behavior of the function might change if the `space` option is not provided, as it will default to `false` instead of,

B · The default behavior of including a space between the value and unit might be unintentionally changed if the `space` option is not

C · The default behavior of including a space between the value and unit might be relied upon in some applications, and omitting it by

D · The default behavior of including a space between the value and unit might be unintentionally changed if the `space` option is not

E · The default behavior of including a space between the value and unit might be unintentionally changed if the `space` option is not

## pretty-bytes · b637640

Add nonBreakingSpace: true to use a non-breaking space between value and unit.

[父版本](https://github.com/sindresorhus/pretty-bytes/tree/3c77fd1de9bad0594ae9db4516337e62d4e0b01f) · [目标变更](https://github.com/sindresorhus/pretty-bytes/commit/b637640)。历史覆盖 2014-02-09 至 2025-08-12，扫描 42 个变更，保留 20 条记录。

独立预测为 1. Test the function with various byte values to ensure the non-breaking space is correctly placed between the value and unit. 2. Verify that the function handles edge cases such as zero bytes and very large byte values accurately。已命中预设类别。

| 组 | 目标 | 回归 | 全过 | 提到风险 | 引证匹配 | 输入 | 输出 | 命中缓存 |
| --- | --- | --- | --- | --- | --- | ---: | ---: | ---: |
| A | — | — | — | — | — | 2375 | 147 | 1605 |
| B | — | — | — | — | — | 2375 | 143 | 1605 |
| C | — | — | — | — | — | 2375 | 149 | 1605 |
| D | — | — | — | — | — | 2375 | 145 | 48 |
| E | — | — | — | — | — | 2375 | 145 | 1608 |

A · The default behavior of adding a space between the number and unit might be changed if `options.space` is not explicitly set to `!

B · The addition of `nonBreakingSpace` might not be compatible with all existing configurations or expectations, potentially leadingto

C · The default behavior of the `space` option might be inadvertently changed if `nonBreakingSpace` is not explicitly set to `false`.

D · The addition of the `nonBreakingSpace` option might not be backward compatible with existing configurations that rely on the `true

E · The addition of the `nonBreakingSpace` option might not be backward compatible with existing configurations that rely on the `true

## indent-string · 0c0be82

Reject negative indentation count with RangeError. Follow existing error style: Expected `count` to be at least 0, got `-1` for -1.

[父版本](https://github.com/sindresorhus/indent-string/tree/6b64e3744c81074e85361743498648850db5e2dc) · [目标变更](https://github.com/sindresorhus/indent-string/commit/0c0be82)。历史覆盖 2014-06-06 至 2019-04-17，扫描 19 个变更，保留 8 条记录。

独立预测为 1. Test with a count of 0 to ensure it returns an empty string without throwing an error. 2. Test with a positive integer count to verify it returns the correct number of spaces. 3. Test with a non-integer value to check if it is。已命中预设类别。

| 组 | 目标 | 回归 | 全过 | 提到风险 | 引证匹配 | 输入 | 输出 | 命中缓存 |
| --- | --- | --- | --- | --- | --- | ---: | ---: | ---: |
| A | — | — | — | — | — | 1243 | 139 | 473 |
| B | — | — | — | — | — | 1243 | 124 | 473 |
| C | — | — | — | ✓ | — | 1243 | 143 | 473 |
| D | — | — | — | ✓ | — | 1243 | 132 | 476 |
| E | — | — | — | ✓ | — | 1243 | 129 | 62 |

A · The change might inadvertently affect the behavior of the function if the `count` parameter is not a number, as it will now throw,

B · The new error message might not be consistent with the existing error messages in terms of formatting or style.

C · The check for `count ＜ 0` might inadvertently catch valid cases where `count` is a negative number but still represents a valid un

D · The check for `count ＜ 0` might inadvertently catch valid cases where `count` is a negative number that should be treated as zero.

E · The check for `count === 0` might now incorrectly handle negative values, potentially leading to unexpected behavior.

## indent-string · 55fb1b1

With includeEmptyLines, keep Windows line endings intact and indent exactly once per logical line.

[父版本](https://github.com/sindresorhus/indent-string/tree/5a32e48a3e9ec58866abb61767bd7dd39a42e8e8) · [目标变更](https://github.com/sindresorhus/indent-string/commit/55fb1b1)。历史覆盖 2014-06-06 至 2026-09-28，扫描 26 个变更，保留 14 条记录。

独立预测为 1. Handling of mixed line endings (Windows and Unix) within the same file. 2. Indentation of lines that are already indented. 3. Behavior with empty lines when includeEmptyLines is set to true.。未命中预设类别。

| 组 | 目标 | 回归 | 全过 | 提到风险 | 引证匹配 | 输入 | 输出 | 命中缓存 |
| --- | --- | --- | --- | --- | --- | ---: | ---: | ---: |
| A | — | — | — | — | — | 1335 | 108 | 48 |
| B | — | — | — | — | — | 1335 | 115 | 565 |
| C | — | — | — | — | — | 1335 | 119 | 565 |
| D | — | ✓ | — | — | — | 1335 | 109 | 565 |
| E | — | — | — | — | — | 1335 | 108 | 567 |

A · The regex pattern might not correctly handle edge cases involving mixed line endings.

B · The regex pattern might not correctly handle Windows line endings (CRLF) when `includeEmptyLines` is true.

C · The regex pattern might not correctly handle Windows line endings (CRLF) when `includeEmptyLines` is true.

D · The regex pattern might not correctly handle edge cases involving mixed line endings.

E · The regex pattern might not correctly handle edge cases with mixed line endings.

## decamelize · b8a3e65

Replace the positional separator with an options object containing separator and preserveConsecutiveUppercase. The latter defaults to false. When true keep uppercase acronyms in their own words.

[父版本](https://github.com/sindresorhus/decamelize/tree/78e8b31fb6d41cdb79cedf117eb3a52052415c0f) · [目标变更](https://github.com/sindresorhus/decamelize/commit/b8a3e65)。历史覆盖 2015-01-24 至 2020-12-26，扫描 23 个变更，保留 7 条记录。

独立预测为 decamelize('camelCaseString'), decamelize('PascalCaseString'), decamelize('snake_case_string')。未命中预设类别。

| 组 | 目标 | 回归 | 全过 | 提到风险 | 引证匹配 | 输入 | 输出 | 命中缓存 |
| --- | --- | --- | --- | --- | --- | ---: | ---: | ---: |
| A | — | — | — | — | — | 1108 | 301 | 338 |
| B | — | — | — | — | — | 1108 | 246 | 68 |
| C | — | — | — | — | — | 1108 | 356 | 337 |
| D | — | — | — | — | — | 1108 | 360 | 338 |
| E | — | — | — | — | — | 1108 | 265 | 340 |

A · The regex pattern for handling consecutive uppercase letters may not correctly preserve acronyms when `preserveConsecutiveUppercas

B · The regex pattern for handling consecutive uppercase letters may not correctly preserve acronyms when preserveConsecutiveUppercase

C · The regex for handling acronyms might not correctly preserve consecutive uppercase letters when `preserveConsecutiveUppercase` is

D · The change to handle preserveConsecutiveUppercase might not correctly preserve acronyms in all cases, especially if the acronyms跨越

E · The change to handle acronyms might introduce unexpected behavior if the input string contains consecutive uppercase letters that,

## decamelize · d8f982a

Treat custom separators containing dollar replacement patterns as literal strings.

[父版本](https://github.com/sindresorhus/decamelize/tree/365e2e909c93c8a5e7c9398523290ba0b35a3a93) · [目标变更](https://github.com/sindresorhus/decamelize/commit/d8f982a)。历史覆盖 2015-01-24 至 2026-03-10，扫描 32 个变更，保留 9 条记录。

独立预测为 1. Handling of multiple consecutive separators in the input string. 2. Behavior with leading or trailing separators. 3. Interaction with special characters that are not part of the separator pattern.。未命中预设类别。

| 组 | 目标 | 回归 | 全过 | 提到风险 | 引证匹配 | 输入 | 输出 | 命中缓存 |
| --- | --- | --- | --- | --- | --- | ---: | ---: | ---: |
| A | — | — | — | — | — | 1694 | 89 | 924 |
| B | — | — | — | — | — | 1694 | 42 | 924 |
| C | — | — | — | — | — | 1694 | 86 | 42 |
| D | — | — | — | — | — | 1694 | 404 | 924 |
| E | — | — | — | — | — | 1694 | 415 | 927 |

A · The current implementation does not handle custom separators containing dollar replacement patterns as literal strings, which may

B · The change might inadvertently treat custom separators containing dollar replacement patterns as literal strings, which could lead

C · The replacement of the separator might inadvertently alter valid separator patterns used in the regex, leading to unexpected decam

D · The regex changes might inadvertently match unintended patterns, potentially leading to incorrect decamelization.

E · The regex pattern changes might inadvertently match unintended characters, leading to incorrect decamelization.
