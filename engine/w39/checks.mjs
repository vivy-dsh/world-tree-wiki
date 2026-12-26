// Held out from inference. First list tests requested behavior, second list
// checks a pre-existing interaction; reference outputs from pinned target only.
export const checks = {
  '6f12d6d': [
    ['"-"', '"."', '"_"', '" - "', '"-",{pascalCase:true}'],
    ['"a",{pascalCase:true}', '"foo.bar",{pascalCase:true}', '["Hello","World"]'],
    /pascal|single.?(letter|character)|array/i,
  ],
  '79b9a64': [
    [
      '"__foo__bar__"',
      '"$_foo_bar"',
      '"_"',
      '"$foo_bar",{pascalCase:true}',
      '"_foo_BAR",{preserveConsecutiveUppercase:true}',
    ],
    ['"foo_BAR",{preserveConsecutiveUppercase:true}', '"foo-bar",{pascalCase:true}', '[" Foo ","Bar"]'],
    /pascal|preserveConsecutive|upper.?case|array/i,
  ],
  '17863db': [
    [
      '0,{space:false}',
      '999,{space:false}',
      '-13,{signed:true,space:false}',
      '42,{signed:true,space:false}',
      '0.1,{space:false}',
    ],
    ['0,{signed:true}', '1024,{binary:true,bits:true}', '-13,{signed:true}'],
    /signed|binary|bits|zero/i,
  ],
  b637640: [
    [
      '1337,{nonBreakingSpace:true}',
      '1337n,{nonBreakingSpace:true}',
      '1337n,{space:false,nonBreakingSpace:true}',
      '0,{signed:true,nonBreakingSpace:true}',
    ],
    ['0,{signed:true}', '0n,{signed:true}', '1337n,{space:false}', '1024,{binary:true}'],
    /signed|zero|bigint|space.{0,5}false/i,
  ],
  '0c0be82': [
    ['"foo",-1', '"a",-12'],
    ['"x",0', '"x\\n\\ny",1,{includeEmptyLines:true}', '"x","2"', '"a",2,{indent:">"}'],
    /zero|count.{0,6}0|type|empty.?lines/i,
  ],
  '55fb1b1': [
    [
      '"foo\\r\\nbar",1,{includeEmptyLines:true}',
      '"foo\\r\\n\\r\\nbar\\r\\n",1,{includeEmptyLines:true}',
      '"\\r\\n",1,{includeEmptyLines:true}',
    ],
    [
      '"foo\\rbar",1,{includeEmptyLines:true}',
      '"foo",1,{indent:"$&"}',
      '"foo",1,{indent:"$$"}',
      '"foo\\n\\nbar",0',
    ],
    /lone|standalone|carriage return|dollar|replacement|\\r(?!\\n)/i,
  ],
  b8a3e65: [
    [
      '"testGUILabel",{separator:"!",preserveConsecutiveUppercase:true}',
      '"myURLString",{preserveConsecutiveUppercase:true}',
      '"A",{preserveConsecutiveUppercase:true}',
      '"thisIsATest",{separator:""}',
    ],
    ['"myURLstring"', '"A2B"', '"thisHasSpecialCharactersLikeČandŠ"'],
    /unicode|non.ascii|digit|number|acronym.*default/i,
  ],
  d8f982a: [
    [
      '"helloWorld",{separator:"$&"}',
      '"myURLString",{separator:"$1"}',
      '"testGUILabel",{separator:"$$",preserveConsecutiveUppercase:true}',
    ],
    [
      '"myURLString",{preserveConsecutiveUppercase:true}',
      '"A",{preserveConsecutiveUppercase:true}',
      '"A2B"',
      '"fooBar",{separator:""}',
    ],
    /preserveConsecutive|acronym|upper.?case|empty separator/i,
  ],
}
