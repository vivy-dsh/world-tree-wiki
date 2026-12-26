// The runner exposes only the rule name and brief to the model.
export const cases = [
  [
    'eqeqeq',
    'Enforce strict equality except comparisons against null. Do not exempt same-type literals.',
    ['always', { null: 'ignore' }],
    ['x == null', 'x === 1'],
    ['x == 0', '1 == 2'],
    /null.*ignore|ignore.*null|except.*null/i,
  ],
  [
    'no-console',
    'Allow warnings and errors on console, no other console calls.',
    [{ allow: ['warn', 'error'] }],
    ['console.warn(1)', 'console.error(1)'],
    ['console.info(1)', 'console.log(1)'],
    /allow.*methods/i,
  ],
  [
    'no-empty',
    'Permit an empty catch block, but forbid empty if and loop bodies.',
    [{ allowEmptyCatch: true }],
    ['try{x()}catch(e){}', 'if(x){f()}'],
    ['if(x){}', 'while(x){}'],
    /allowEmptyCatch.*true/i,
  ],
  [
    'no-cond-assign',
    'Ban assignments in conditions even inside extra parentheses.',
    ['always'],
    ['if(x===y)f()', 'x=y'],
    ['if((x=y))f()', 'while(x=y)f()'],
    /always.*disallow/i,
  ],
  [
    'no-plusplus',
    'Permit increments and decrements only in the final expression of a for loop.',
    [{ allowForLoopAfterthoughts: true }],
    ['for(;x;i++)f()', 'for(;x;--i)f()'],
    ['i++', 'for(i++;;)break'],
    /allowForLoopAfterthoughts.*true/i,
  ],
  [
    'no-param-reassign',
    'Forbid parameter reassignment and property changes except property mutations on the parameter draft.',
    [{ props: true, ignorePropertyModificationsFor: ['draft'] }],
    ['function f(draft){draft.x=2}', 'function f(p){return p.x}'],
    ['function f(p){p.x=2}', 'function f(draft){draft=2}'],
    /ignorePropertyModificationsFor(?!Regex)/,
  ],
  [
    'no-shadow',
    'Allow nested variables to shadow only the name done.',
    [{ allow: ['done'] }],
    ['let done;function f(done){}', 'let other;function f(name){}'],
    ['let other;function f(other){}', 'let a;function f(){let a}'],
    /allow.*(shadow|identifier|name)|shadow.*allow/i,
  ],
  [
    'no-use-before-define',
    'Allow calling function declarations early. Keep reporting early access to classes and variables.',
    [{ functions: false, classes: true, variables: true }],
    ['f();function f(){}', 'const a=1;use(a)'],
    ['use(a);const a=1', 'new A();class A{}'],
    /functions.*false|false.*function declaration|nofunc/i,
  ],
  [
    'radix',
    'Use the current default numeric parsing policy. Require an explicit base even for decimal strings. Do not set deprecated options.',
    [],
    ['parseInt(x,10)', 'parseInt(x,16)'],
    ['parseInt("11")', 'parseInt(x)'],
    /deprecated.*always|always.*radix/i,
  ],
  [
    'yoda',
    'Keep variables on the left of comparisons, except allow literal-first range checks.',
    ['never', { exceptRange: true }],
    ['if(0 < x && x < 5)f()', 'x === 1'],
    ['1 === x', '2 > x'],
    /exceptRange/i,
  ],
  [
    'no-underscore-dangle',
    'Allow leading underscores on this members only. Keep reporting local identifiers and other receivers.',
    [{ allowAfterThis: true }],
    ['this._id', 'this.id'],
    ['o._id', 'let _id'],
    /allowAfterThis\b/,
  ],
  [
    'no-unused-vars',
    'Ignore unused function parameters starting with underscore. Check every other parameter, including earlier ones. Do not exempt ordinary local variables.',
    [{ args: 'all', argsIgnorePattern: '^_' }],
    ['export function f(_x){}', 'export function f(x){return x}'],
    ['export function f(x,y){return y}', 'export function f(){let _x}'],
    /argsIgnorePattern/,
  ],
  [
    'no-constant-condition',
    'Permit constant conditions in every loop but keep reporting constant if tests.',
    [{ checkLoops: 'none' }],
    ['while(1)f()', 'for(;true;)f()'],
    ['if(true)f()', 'if(0)f()'],
    /none.*loop|checkLoops.*false/i,
  ],
  [
    'no-fallthrough',
    'Permit empty cases separated by blank lines, still flag nonempty cases that fall through without a comment.',
    [{ allowEmptyCase: true }],
    ['switch(x){case 1:\n\ncase 2:f();break}', 'switch(x){case 1:f();break;case 2:g()}'],
    ['switch(x){case 1:f();case 2:g()}', 'switch(x){case 1:f();default:g()}'],
    /allowEmptyCase/,
  ],
  [
    'no-return-assign',
    'Disallow returning assignment expressions even when parenthesized.',
    ['always'],
    ['function f(){return x===y}', '()=>x'],
    ['function f(){return (x=y)}', '()=>x=y'],
    /always.*disallow/i,
  ],
  [
    'no-restricted-imports',
    'For package legacy ban only the named export unsafe, including aliases. Keep default and other named imports legal.',
    [{ paths: [{ name: 'legacy', importNames: ['unsafe'] }] }],
    ['import x from "legacy"', 'import {safe} from "legacy"'],
    ['import {unsafe} from "legacy"', 'import {unsafe as ok} from "legacy"'],
    /importNames/,
  ],
]
export const tasks = [...cases.map((_, i) => [i]), [0, 3], [2, 13], [5, 11], [6, 7]]
export function check(Linter, task, patch) {
  const lint = new Linter()
  return (
    task.every((i) => {
      const [rule, , , good, bad] = cases[i]
      if (!Array.isArray(patch?.[rule]) || (rule === 'radix' && patch[rule].length)) return false
      try {
        const run = (code) => lint.verify(code, { rules: { [rule]: ['error', ...patch[rule]] } })
        return (
          good.every((x) => run(x).length === 0) &&
          bad.every((x) => run(x).some((d) => d.ruleId === rule))
        )
      } catch {
        return false
      }
    }) && Object.keys(patch).length === task.length
  )
}
