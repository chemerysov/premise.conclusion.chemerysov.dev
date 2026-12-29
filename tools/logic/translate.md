# Translating arguments into logic

Each argument in the file you were given is a list of numbered sentences. Write what each sentence says as a formula in SMT-LIB 2, the language of the solver Z3. A program then decides from your formulas whether the argument is a good one. Many of these arguments have faults, and finding them is the purpose of the work, so the only thing that counts is that every formula says exactly what its sentence says.

**Translate, never repair.** Do not make an argument work. If two sentences do not connect, the formulas must not connect either. Take each sentence alone, as a careful reader would who knows nothing of the subject, and write no more and no less than it says. Do not fill in what the author probably meant.

## The form

Fill in the empty fields and change nothing else. Each file has the arguments by name:

```yaml
waits-for-ship:
  about: "The execution waits for the ship from Delos. Speaker: Crito"
  declare: |
    (declare-sort Person 0) ; people
    (declare-const socrates Person) ; Socrates
    (declare-const arrival Int) ; the day on which the ship arrives
    (declare-fun say-must-die (Person Int) Bool) ; the officials say that the person must die on the day
    (declare-fun must-die (Person Int) Bool) ; the person must die on the day
  steps:
    - says: "The officials say that Socrates must die on the day after the ship arrives."
      means: "(say-must-die socrates (+ arrival 1))"
    - says: "Socrates must die on the day after the ship arrives."
      means: "(must-die socrates (+ arrival 1))"
  truths: []
```

- `declare` holds every sort, constant and function, one to a line, each with its plain meaning after `;`. Every line needs the meaning.
- `means` is one formula of the type Bool, in double quotes, without `assert`.
- Use `declare-sort`, `declare-const`, `declare-fun`, `Bool`, `Int`, `and`, `or`, `not`, `=>`, `=`, `distinct`, `forall`, `exists`. No `define-fun`, no arrays, no strings. Names are lowercase words joined by hyphens, and not words of SMT-LIB itself.

## What a formula has to keep

- **What somebody says, thinks, holds or orders is not what is so.** "The officials say that he must die" and "he must die" are two different symbols. The same holds for "Crito believes", "for Plato", "seems", "wants", "tries to", "is said to".
- **Ought, may, can, must and is are different.** "Escaping is wrong" and "Socrates ought not to escape" are two different symbols.
- **Probably and certainly are different.** "The speech is probably serious" gets a symbol of its own: `probably-serious`. A sentence that says when something is probable, such as "Whoever repeats a claim probably means it", leads to the same symbol.
- **General and single are different.** "Whoever stays agrees" is `forall`; "Socrates agreed" is about Socrates. One example never becomes a rule. "Most" and "often" are not `forall`.
- **Because, in order to, by, only, more than, never** each say something. "He stays because he agreed" says that he stays, that he agreed, and that the second is the reason for the first.
- **Time and condition.** "If", "unless", "while", "until" and "once" are part of what is said.
- **Every part of a sentence.** A sentence that says two things becomes `and`. A remark that only explains a name ("Sunium, a cape near Athens") may be left out.

Build the formulas from people, acts and the relations between them where the sentence talks about such things. A single Bool for a whole sentence hides whether it connects with the others: use one only for a sentence that has no parts in common with any other.

## When two wordings share a symbol

Use one symbol for the same words, and for two different wordings only when any careful reader would say that they mean exactly the same. Then name both wordings in the comment: `; the person ruins his soul ("harms the soul", "makes the soul worse")`. When you hesitate, use two symbols.

`truths` is for what is true by the meaning of the words alone, and only where the formulas need it said: whoever stays does not leave; a father is a parent; what is always so is so today. Each has `says` and `means`, like a step. A fact about the world, about Athens, about people or about right and wrong is never such a truth, however obvious: if an argument needs one, it is missing in the argument, and that is what the program has to find. Nearly every argument needs no truths; leave `truths: []`.

## Before you finish

Run this from the top of the repository, with your file in place of the example:

```bash
node ./tools/logic.mjs crito --file /path/to/your/file.yaml --only-read
```

It says whether every formula can be read, and nothing about whether the arguments are good. Correct what it cannot read. Do not run the solver on the arguments in any other way, do not look at other translations, and do not open the arguments on the site.
