// The page of a work, set as a book of A4 sheets: the text in one column, and
// beside it, at every argument, the chart of the work with the argument
// marked. The content comes from ./src/lib/book.ts as data. The design is that
// of the site: black hairlines on warm paper and one red, premises in outlined
// boxes, conclusions in black ones.

#let d = json(bytes(sys.inputs.data))

#let paper = rgb("#f3efe6")
#let ink = rgb("#1c1a17")
#let red = rgb("#c2371c")
#let soft = rgb("#6b655a")
#let hair = rgb("#cfc8b8")
#let mid = rgb("#a39b8b")
#let blush = rgb("#f2a590")
#let ochre = rgb("#b8862d")
#let centre = rgb("#3a6b93")
#let faint = rgb("#ddd6c8")

// Whether every remark is written out in the text, under the step it belongs to.
#let inside = sys.inputs.at("notes", default: "beside") == "inside"

// The sheet: the column of the text, the column beside it for the charts and
// the remarks, and the two together. With the remarks in the text, the second
// column holds the charts only, and the text takes a part of its room.
#let left-edge = 20mm
#let column = if inside { 126mm } else { 112mm }
#let gutter = if inside { 6mm } else { 7mm }
#let aside = if inside { 42mm } else { 55mm }
#let full = column + gutter + aside
#let head-room = 20mm
#let foot-room = 17mm
#let thin = 0.5pt

#set document(title: d.title, author: "Premise Conclusion", description: d.summary, keywords: (d.title, "philosophy", "arguments"), date: auto)
#set text(font: ("Reading", "Reading Other"), size: 8.8pt, fill: ink, lang: "en", region: "gb", hyphenate: true, number-type: "lining")
#set par(leading: 0.58em, spacing: 0.9em, justify: true, linebreaks: "optimized")
#set smartquote(enabled: false)
#set block(spacing: 0.9em)

#let label-type(size: 6.4pt, fill: soft, weight: 400, body) = text(font: "Label", size: size, fill: fill, weight: weight, body)
#let small(size: 7.4pt, body) = {
  set text(font: ("Reading Small", "Reading Other"), size: size)
  body
}

// Three dots, the sign for "therefore": the mark of the site.
#let dots(size, fill: red) = box(width: size * 1.1, height: size, {
  let r = size * 0.145
  for (x, y) in ((0.5, 0.18), (0.17, 0.82), (0.83, 0.82)) {
    place(top + left, dx: x * size * 1.1 - r, dy: y * size - r, circle(radius: r, fill: fill))
  }
})
#let mark(size, fill: ink) = text(size: size, weight: 500, fill: fill)[Premise#h(0.32em)#box(baseline: -0.02em, dots(size * 0.62))#h(0.32em)Conclusion]

// ───────── The chart ─────────

// The colours of the edge, of the ground and of the number of a box, and of the lines.
#let looks = (
  quiet: (edge: rgb("#c9c2b4"), ground: rgb("#c9c2b4"), number: white),
  faint: (edge: rgb("#d5cebf"), ground: none, number: none),
  copy: (edge: ochre, ground: ochre, number: white),
  rests: (edge: blush, ground: blush, number: white),
  here: (edge: red, ground: red, number: white),
  leads: (edge: ink, ground: ink, number: white),
  premise: (edge: ink, ground: none, number: ink),
  end: (edge: ink, ground: ink, number: white),
  // A central argument: its premises, and its conclusion where no other argument rests on it.
  core: (edge: centre, ground: none, number: centre),
  crown: (edge: centre, ground: centre, number: white),
)
// Draws a chart as wide as told, each unit of its height "tall" high. With
// "numbers", every box is a link and holds the number of the page it leads to.
#let chart(drawing, width, tall, line: 0.35pt, numbers: false) = {
  // A box that holds a number is taller.
  let stout = if numbers { 1.55 } else { 1 }
  let u = width / d.frame.at(0)
  let (w, h) = (d.shape.at(0) * u, d.shape.at(1) * tall * stout)
  let high = calc.max(..drawing.boxes.map(b => b.y)) * tall + h / 2
  figure(
    kind: "chart",
    supplement: none,
    numbering: none,
    outlined: false,
    alt: drawing.says,
    block(width: width, height: high, {
      set align(top + left)
      for l in drawing.lines {
        place(curve(
          stroke: (paint: looks.at(l.tone).edge, thickness: line * if l.tone in ("here", "leads") { 1.5 } else { 1 }, join: "miter"),
          curve.move((l.at.at(0).at(0) * u, l.at.at(0).at(1) * tall)),
          ..l.at.slice(1).map(((x, y)) => curve.line((x * u, y * tall))),
        ))
      }
      for b in drawing.boxes {
        let look = looks.at(b.tone)
        let face = rect(
          width: w,
          height: h,
          inset: 0pt,
          fill: if b.leaf { none } else { look.ground },
          stroke: (paint: look.edge, thickness: line * if b.leaf { 1.5 } else { 1.2 }, dash: if b.added { (1pt, 0.8pt) }),
          if numbers and look.number != none {
            set align(center + horizon)
            context label-type(size: calc.min(6.8pt, h * 0.66), weight: 500, fill: look.number, str(counter(page).at(label("a-" + b.to)).first()))
          },
        )
        place(dx: b.x * u - w / 2, dy: b.y * tall - h / 2, if numbers { link(label("a-" + b.to), face) } else { face })
      }
    }),
  )
}
// How tall the chart is, in units, with every argument closed, and at most with one selected.
#let high = calc.max(..d.whole.boxes.map(b => b.y)) + d.shape.at(1) / 2
#let tallest = d.frame.at(1)
// Beside an argument.
#let small-tall = calc.min(aside / d.frame.at(0) * 2.4, 25mm / tallest)
#let small-chart(drawing) = link(<map>, chart(drawing, aside, small-tall))

// ───────── Running text ─────────

#let page-of(name) = context counter(page).at(label(name)).first()
#let go(name, body) = link(label(name), underline(stroke: 0.6pt + red, offset: 0.18em, extent: 0pt, body))
#let away(url, body) = link(url, underline(stroke: 0.4pt, offset: 0.18em, body))
#let to-term(id, body) = link(label("t-" + id), underline(stroke: (paint: mid, thickness: 0.7pt, dash: (0.01pt, 1.7pt), cap: "round"), offset: 0.2em, evade: false, body))
#let sheet(name, fill: soft) = label-type(size: 0.72em, fill: fill)[p.#h(0.15em)#page-of(name)]

// The numbers of references: each leads to the reference, which names the pages it is used on.
#let cites(numbers, fill: red) = numbers.map(n => [#metadata(n)<cited>#link(label("r-" + str(n)), label-type(size: 0.72em, fill: fill)[\[#n\]])]).join(h(0.18em))

#let run(pieces, whole: none, dark: false) = for p in pieces {
  if type(p) == str {
    if whole == none or p.trim() == "" or p.trim() in (".", ",", ";", ":") { p } else if "url" in whole { away(whole.url, p) } else { go("a-" + whole.to, p) }
  } else if "cites" in p { cites(p.cites, fill: if dark { blush } else { red }) } else if "term" in p { to-term(p.term, p.words) } else if "place" in p [#metadata(none)#label("t-" + p.place)#p.words] else if "to" in p {
    if p.to.starts-with("src-") { link(label(p.to), underline(stroke: 0.4pt + red, offset: 0.18em, p.words)) } else { go("a-" + p.to, p.words) }
  } else { away(p.url, p.words) }
}
// Running text in paragraphs.
#let flow(paragraphs) = paragraphs.map(p => run(p)).join(parbreak())
// A link to an argument that a reader may want to turn to, with its page.
#let turn(p) = if "to" in p [#go("a-" + p.to, p.words)~#box(sheet("a-" + p.to))] else { away(p.url, p.words) }

// A remark, which opens on the page of the site under its label, stands beside the argument under a number.
// The number in the text leads to the remark, and the number of the remark back.
#let raised(body) = super(typographic: false, baseline: -0.42em, size: 5.6pt, text(font: "Label", weight: 600, body))
#let remark(note) = [#h(0.12em)#link(label(note.id), raised(str(note.n)))]
#let stop(label) = if label.ends-with(regex("[?!.]")) { label } else { label + "." }
#let beside(note) = block(above: 0pt, below: 1.5mm, small(size: 7.2pt, {
  set par(leading: 0.48em, justify: false)
  set text(hyphenate: true)
  grid(
    columns: (4.4mm, 1fr),
    [#label-type(size: 5.8pt, fill: ink, weight: 600, str(note.n))#label(note.id)], [#text(weight: 600, stop(note.label)) #run(note.text)],
  )
}))

// A remark written out in the text: its label, and the remark after it, in small type.
#let written(note, dark: false) = block(above: 2.4mm, below: 0pt, small(size: 7.6pt, {
  set par(justify: false, leading: 0.5em)
  set text(fill: if dark { white } else { ink })
  [#text(weight: 600, stop(note.label)) #run(note.text, dark: dark)]
}))

// ───────── A list of steps ─────────

#let rail = 2.9mm
#let gap = 1.15mm
// A step is one box. With the remarks in the text it is made of pieces, one for the statement with the first remark
// and one for every further remark, so that a long box can go on over the next sheet between two remarks.
#let row(step, i, last) = {
  let dark = step.so != ""
  let line-ink = 0.5pt + ink
  let edge = if step.added { (paint: ink, thickness: 0.5pt, dash: (2.1pt, 1.6pt)) } else { line-ink }
  let tone = if dark { rgb("#b9b2a3") } else { soft }
  let statement = {
    set par(justify: false, leading: 0.5em, spacing: 0.55em)
    set text(fill: if dark { white } else { ink }, hyphenate: false)
    place(dx: -7.6mm, dy: 0.18em, box(width: 7.6mm, align(center, label-type(size: 6.2pt, fill: tone)[#(i + 1).])))
    if dark { text(style: "italic", fill: blush)[So, from #step.so: ] }
    {
      set text(weight: if dark { 500 } else { 400 })
      run(step.text, whole: step.to.at(0, default: none), dark: dark)
    }
    let numbers = if step.cites != () {
      set text(size: 6.2pt / 0.72)
      cites(step.cites, fill: if dark { blush } else { red })
    }
    let marks = {
      set text(fill: if dark { white } else { ink })
      if not inside { step.notes.map(remark).join(raised[,]) }
    }
    if step.from == "" { if step.cites != () [ ] + numbers + marks } else {
      v(0.55em, weak: true)
      block({
        set par(leading: 0.5em)
        label-type(size: 6.2pt, fill: tone)[#step.from#if step.cites != () [ ]#numbers#marks#if step.to != () and "to" in step.to.at(0) [#h(1fr)#box[p.#h(0.15em)#page-of("a-" + step.to.at(0).to)]]]
      })
    }
    if inside and step.notes != () {
      v(1.6mm, weak: true)
      std.line(length: 100%, stroke: 0.4pt + if dark { rgb("#5d574d") } else { hair })
      written(step.notes.first(), dark: dark)
    }
  }
  let pieces = (statement,) + if inside { step.notes.slice(calc.min(1, step.notes.len())).map(note => written(note, dark: dark)) }
  let end = pieces.len() - 1
  pieces.enumerate().map(((n, piece)) => context {
    let body = block(
      width: column,
      fill: if dark { ink } else { none },
      // Two dark pieces that touch overlap a little, so that no light line shows between them.
      outset: (top: if dark and n > 0 { 0.4pt } else { 0pt }),
      stroke: (left: edge, right: edge, ..if n == 0 { (top: edge) }, ..if n == end { (bottom: edge) }),
      inset: (left: 7.6mm, right: 3mm, top: if n == 0 { 1.75mm } else { 0pt }, bottom: if n == end { 1.75mm } else { 2.4mm }),
      piece,
    )
    let high = measure(body).height
    let low = high + if n == end { gap } else { 0mm }
    block(breakable: false, width: column, below: if n < end { 0pt } else if last { 0.9em } else { gap }, above: 0pt, {
      for (c, (kind, shift)) in step.rails.enumerate() {
        let x = -(c + 1) * rail
        if n > 0 {
          if kind not in ("", "z") { place(dx: x, dy: 0pt, std.line(start: (0mm, 0mm), end: (0mm, low), stroke: line-ink)) }
        } else if kind != "" {
          let y = high / 2 + shift * 1.1mm
          let (from, to) = if kind == "a" { (y, low) } else if kind == "z" { (0mm, y) } else { (0mm, low) }
          place(dx: x, dy: 0pt, std.line(start: (0mm, from), end: (0mm, to), stroke: line-ink))
          if kind != "v" {
            place(std.line(start: (x, y), end: (0mm, y), stroke: line-ink))
            if kind == "z" {
              place(std.curve(stroke: line-ink, curve.move((-1.1mm, y - 0.85mm)), curve.line((-0.25mm, y)), curve.line((-1.1mm, y + 0.85mm))))
            } else { place(dx: -0.6mm, dy: y - 0.6mm, circle(radius: 0.6mm, fill: ink)) }
          }
        }
      }
      body
    })
  })
}
// The steps from one to another. The last two stay on one sheet with the line under them ("tail"), so that
// neither a conclusion nor that line ever stands alone; of boxes in pieces, the pieces that touch.
#let rows(items, from, to, tail: none) = {
  let n = items.rows.len()
  let part = items.rows.enumerate().slice(from, to).map(((i, step)) => row(step, i, i == n - 1))
  if to == n and part.len() > 1 {
    let (before, last) = (part.slice(0, -1).flatten(), part.last())
    for one in before.slice(0, -1) { one }
    block(breakable: false, above: 0pt, below: if last.len() > 1 { 0pt } else { 0.9em }, before.last() + last.first() + if not inside { tail })
    for one in last.slice(1) { one }
    if inside { tail }
  } else { part.flatten().join() + if to == n { tail } }
}
// The labels of the remarks on the argument as a whole, on one line under its steps.
#let remarks(notes) = if notes == () { } else if inside {
  block(above: 0.5em, below: 0.9em, inset: (left: 7.6mm, right: 3mm), width: column, for note in notes { written(note) })
} else {
  block(above: 0.5em, below: 0.9em, label-type(size: 6.2pt)[#notes.map(note => [#note.label#text(fill: ink, remark(note))]).join([ #h(0.35em) ])])
}

// ───────── An argument ─────────

// A title on two lines is broken into lines of about one length.
#let even(body) = layout(size => {
  let high(width) = measure(block(width: width, body)).height
  let (low, wide) = (size.width / 2, size.width)
  let whole = high(size.width)
  for _ in range(9) {
    let middle = (low + wide) / 2
    if high(middle) > whole { low = middle } else { wide = middle }
  }
  block(width: wide, body)
})
#show heading: set text(hyphenate: false)
#show heading: set par(justify: false)
#show heading.where(level: 1): it => block(below: 5mm, above: 0pt, sticky: true, {
  set par(leading: 0.34em)
  even(text(font: "Reading Large", size: 22pt, weight: 400, tracking: -0.01em, it.body))
})
#show heading.where(level: 2): it => block(above: 7.5mm, below: 3mm, sticky: true, {
  set par(leading: 0.4em)
  even(text(font: "Reading Large", size: 14.5pt, weight: 400, it.body))
})
#show heading.where(level: 3): it => block(above: 0pt, below: 1.9mm, sticky: true, {
  set par(leading: 0.42em)
  even(text(font: "Reading Large", size: 11.4pt, weight: 500, it.body))
})

#let sign(word) = text(weight: 600)[#word: ]
#let card(item, first: false) = {
  if item.steps == () {
    par[#flow(item.lead) #turn(item.to.at(0)).]
    remarks(item.notes)
  } else {
    block(sticky: true, above: if first { 0.6em } else { 1.5em }, below: 0.7em, [#if item.at("sign", default: "") != "" { sign(item.sign) }#flow(item.lead)])
    block(sticky: true, above: 0.7em, below: 0.65em, {
      set par(justify: false)
      text(style: "italic", fill: soft, hyphenate: false, item.name)
    })
    rows(item.steps.at(0), 0, item.steps.at(0).rows.len(), tail: remarks(item.notes))
  }
}
// What stands under the steps of an argument: what the argument is a premise for, and what stands beside it.
#let after(item) = {
  if item.steps == () { remarks(item.notes) }
  if item.uses != () {
    block(above: 0.9em, {
      set par(justify: false)
      set text(hyphenate: false)
      run(item.uses)
    })
  }
  for group in item.groups {
    if group.apart != () {
      par[#sign(group.sign)#run(group.lead) #for side in group.apart [#side.whose: #turn(side.to). ]]
    }
    for side in group.cards { card(side) }
  }
  for question in item.questions {
    block(sticky: true, above: 1.2em, flow(question.lead))
    block(sticky: true, above: 0.8em, below: 0.6em, {
      set par(justify: false)
      text(weight: 600, question.ask)
    })
    for (i, answer) in question.answers.enumerate() { card(answer, first: i == 0) }
  }
}

// An argument stands in two columns. The head on the left (the title, and as many steps as the chart beside
// them is high) stays on one sheet with the chart; everything after it runs on over as many sheets as it takes,
// with the remarks beside it. Remarks that would run on below the text stand under it instead, in two columns.
#let argument(item) = {
  block(width: column, above: 1.1em, below: 5mm, flow(item.bridge))
  context {
    let tall(body, width) = measure(block(width: width, body)).height
    let steps = item.steps.at(0, default: none)
    let n = if steps == none { 0 } else { steps.rows.len() }
    let own = calc.max(..item.chart.boxes.map(b => b.y + 0.4)) * small-tall
    let head(k) = {
      [#heading(level: 3, item.title)#label("a-" + item.id)]
      block(sticky: true, above: 1.9mm, below: 2.4mm, {
        set par(justify: false)
        text(style: "italic", fill: soft, hyphenate: false, run(item.aim))
      })
      if item.lead != () { block(flow(item.lead)) }
      if k > 0 { rows(steps, 0, k, tail: remarks(item.notes)) }
    }
    // The measured copy of the title carries no name, since a name can be given once.
    let bare(k) = {
      set par(justify: false)
      block(below: 1.9mm, even(text(font: "Reading Large", size: 11.4pt, weight: 500, item.title)))
      block(above: 1.9mm, below: 2.4mm, text(style: "italic", run(item.aim)))
      if item.lead != () { block(flow(item.lead)) }
      if k > 0 { rows(steps, 0, k, tail: remarks(item.notes)) }
    }
    let k = calc.min(1, n)
    while k < n and tall(bare(k), column) < own { k += 1 }
    // A conclusion does not go over to the next sheet alone: the step before it goes along, or the head keeps both.
    if n - k == 1 { if k > 1 and tall(bare(k - 1), column) >= own { k -= 1 } else { k = n } }
    let rest = {
      if k < n { rows(steps, k, n, tail: remarks(item.notes)) }
      after(item)
    }
    let (top, low) = (tall(bare(k), column), tall(rest, column))
    // With the notes in the text a first step can be half a sheet high; it breaks between its notes then.
    let high = inside and top > 75mm
    // The room left under the chart, beside the steps of the head.
    let spare = calc.max(top - own - 3.5mm, 0pt)
    // The remarks that have room beside the text; the others stand under it.
    let notes = if inside { () } else { item.margin }.map(note => (note, tall(beside(note), aside) + 1.5mm))
    let second = ()
    let used = 0pt
    while notes != () and used + notes.first().at(1) <= spare + low + 6mm {
      let (note, high) = notes.remove(0)
      second.push(note)
      used += high
    }
    grid(
      columns: (column, aside),
      column-gutter: gutter,
      row-gutter: if k < n { gap } else { 2.6mm },
      // One cell that cannot break holds the whole row together.
      grid.cell(breakable: high, head(k)),
      grid.cell(breakable: high, block(breakable: false, small-chart(item.chart))),
      rest,
      {
        // The remarks begin right under the chart, unless the sheet ends between the two.
        context if here().position().y > head-room + 5mm { v(-spare) }
        second.map(beside).join()
        [#metadata(none)<noted>]
      },
    )
    if notes != () {
      let left = notes.map(note => note.at(1)).sum() / 2
      let (one, two, sum) = ((), (), 0pt)
      for (note, high) in notes {
        if sum + high / 2 <= left { one.push(note) } else { two.push(note) }
        sum += high
      }
      if two == () { block(width: column, above: 1mm, one.map(beside).join()) } else { block(above: 1mm, grid(columns: (1fr, 1fr), column-gutter: gutter, one.map(beside).join(), two.map(beside).join())) }
    }
  }
  [#metadata(item.id)<ends>]
}

// ───────── The sheets ─────────

// What the head of a sheet names: the part, the section and the argument that go on from the sheet before,
// or the section that begins at its top.
#let header = context {
  let n = here().page()
  let at-top(it) = {
    let place = it.location().position()
    place.page == n and place.y < head-room + 12mm and place.x < left-edge + 10mm
  }
  let above = query(heading.where(level: 1).or(heading.where(level: 2))).filter(it => it.location().page() < n or at-top(it))
  let part = above.rev().find(it => it.level == 1)
  // The section is the last heading, unless a part has begun since.
  let section = if above != () and above.last().level == 2 { above.last() }
  let opens = part != none and at-top(part)
  if part != none and not opens {
    block(width: full, {
      let lead = [#h(0.5em)#box(baseline: -0.28em, std.line(length: 3.4mm, stroke: thin + mid))#h(0.5em)]
      label-type(size: 6.2pt, link(part.location(), part.body))
      if section != none { lead + label-type(size: 6.2pt, fill: ink, link(section.location(), section.body)) }
      v(-0.35em)
      std.line(length: 100%, stroke: thin + hair)
    })
  }
}
#let footer = context block(width: full, {
  link(<contents>, label-type(size: 6.2pt, d.title))
  h(1fr)
  label-type(size: 7.4pt, fill: ink, weight: 500, counter(page).display())
})
// Where an argument goes on from the sheet before, its chart stands at the head of the sheet too, if no
// remark stands beside the text there and the next argument leaves the room.
#let again = context {
  let n = here().page()
  let titles = query(heading.where(level: 3))
  let earlier = titles.filter(it => it.location().page() < n)
  let ends = query(<ends>)
  if earlier != () and earlier.len() <= ends.len() {
    let index = earlier.len() - 1
    let end = ends.at(index).location()
    let noted = query(<noted>).at(index).location()
    let next = titles.at(index + 1, default: none)
    let room = if next != none and next.location().page() == n { next.location().position().y } else { 297mm - foot-room }
    let drawing = d.parts.map(part => part.sections).flatten().map(section => section.args).flatten().at(index).chart
    if (inside or noted.page() < n) and (end.page() > n or (end.page() == n and end.position().y > head-room + 20mm)) and room - head-room > tallest * small-tall + 6mm {
      place(top + left, dx: left-edge + column + gutter, dy: head-room, small-chart(drawing))
    }
  }
}

#set page(
  paper: "a4",
  margin: (left: left-edge, right: 210mm - left-edge - full, top: head-room, bottom: foot-room),
  header: header,
  header-ascent: 6.5mm,
  footer: footer,
  footer-descent: 6.5mm,
)

// ───────── The cover ─────────

#page(margin: 0pt, fill: paper, header: none, footer: none, {
  set par(justify: false)
  place(dx: left-edge, dy: 27mm, mark(15pt))
  place(dx: left-edge, dy: 62mm, block(width: full, {
    set par(leading: 0.24em)
    text(font: "Reading Large", size: 47pt, tracking: -0.015em, d.title)
    v(5mm, weak: true)
    text(font: "Reading Large", size: 25pt, fill: soft, d.when)
  }))
  place(dx: left-edge, dy: 122mm, chart(d.cover, full, calc.min(full / d.frame.at(0) * 2.9, 116mm / high), line: 0.55pt))
  place(bottom + left, dx: left-edge, dy: -24mm, block(width: full, {
    std.line(length: 100%, stroke: thin + ink)
    v(2.5mm, weak: true)
    set text(size: 9.6pt)
    grid(
      columns: (1fr, auto),
      [Arguments condensed by AI from the works cited \ #link(d.address, d.address.replace("https://", ""))], align(right)[Site created by #link("https://chemerysov.dev")[Andrii Chemerysov] \ #d.version],
    )
  }))
})

// ───────── The way in ─────────

#counter(page).update(2)
#let intro = block(width: full, {
  set par(leading: 0.58em, justify: false)
  text(size: 10.6pt, flow(d.intro))
})
#let notice = block(width: full, above: 3.2mm, small({
  set par(justify: false, leading: 0.5em)
  set text(fill: soft, style: "italic", size: 7.6pt)
  run(d.notice)
}))
// The number of the page stands right after the title, so that the eye does not cross a gap to find it.
#let entry(name, body, level) = {
  let place(size) = [\u{a0}\u{a0}#label-type(size: size, fill: red, weight: 500, context str(counter(page).at(name).first()))]
  set text(hyphenate: false)
  if level == 1 {
    block(above: 4mm, below: 1.7mm, breakable: false, sticky: true, link(name, {
      std.line(length: 100%, stroke: thin + ink)
      v(1.4mm, weak: true)
      text(font: "Reading Large", size: 9.6pt, weight: 500)[#body#place(6.4pt)]
    }))
  } else if level == 2 {
    block(above: 1.7mm, below: 1mm, sticky: true, link(name, text(size: 7.2pt, style: "italic", fill: soft, body)))
  } else {
    block(above: 1mm, below: 1mm, link(name, par(hanging-indent: 2mm, text(size: 7.2pt)[#body#place(5.6pt)])))
  }
}
#let contents = small({
  set par(justify: false, leading: 0.4em)
  for (i, part) in d.parts.enumerate() {
    entry(label("part-" + str(i)), part.title, 1)
    for (j, section) in part.sections.enumerate() {
      entry(label("s-" + str(i) + "-" + str(j)), section.title, 2)
      for item in section.args { entry(label("a-" + item.id), item.title, 3) }
    }
  }
  entry(<sources>, "Sources", 1)
  entry(<gaps>, "Gaps in the sources", 3)
  entry(<works>, "Works used", 3)
  entry(<details>, "References in detail", 3)
})
// One sheet holds the way in: the chart is as tall as the contents in three columns leave room for.
#context {
  let gap = 6mm
  let third = (full - 2 * gap) / 3
  let list = measure(block(width: third, contents)).height / 3 + 9mm
  let words = measure(block(width: full, intro + notice)).height
  let room = 297mm - head-room - foot-room - words - list - 14mm
  intro
  notice
  block(above: 7mm, below: 7mm)[#chart(d.whole, full, calc.min(full / d.frame.at(0) * 2.6, room / high), line: 0.5pt, numbers: true)<map>]
  [#metadata(none)<contents>]
  columns(3, gutter: gap, contents)
}

// ───────── The arguments ─────────

#pagebreak()
#set page(foreground: again)
#for (i, part) in d.parts.enumerate() {
  // A part goes on where the part before it ends, under a line across the sheet.
  if i > 0 { block(sticky: true, above: 11mm, below: 4.5mm, std.line(length: 100%, stroke: 0.7pt + ink)) }
  [#heading(level: 1, part.title)#label("part-" + str(i))]
  block(below: 6mm, chart(part.chart, full, calc.min(full / d.frame.at(0) * 1.9, 37mm / high), line: 0.4pt))
  if part.intro != () { block(width: column, below: 6mm, flow(part.intro)) }
  for (j, section) in part.sections.enumerate() {
    [#heading(level: 2, section.title)#label("s-" + str(i) + "-" + str(j))]
    for item in section.args { argument(item) }
    block(width: column, flow(section.close))
  }
}

// ───────── The works and the references ─────────

// Three columns that run on from one list to the next, and begin where the arguments end.
#block(sticky: true, above: 11mm, below: 4.5mm, std.line(length: 100%, stroke: 0.7pt + ink))
#columns(3, gutter: 6mm)[
#set par(justify: false, leading: 0.48em)
#show heading.where(level: 1): it => block(above: 7mm, below: 3.4mm, sticky: true, text(font: "Reading Large", size: 17pt, weight: 400, it.body))
#show heading.where(level: 2): it => block(above: 6mm, below: 2.6mm, sticky: true, text(font: "Reading Large", size: 11.5pt, weight: 500, it.body))
#heading(level: 1)[Sources]<sources>
#heading(level: 2)[Gaps in the sources]<gaps>
#small(size: 7.6pt, for line in d.gaps { block(above: 0pt, below: 1.8mm, line) })
#heading(level: 2)[Works used]<works>
#small(size: 7.2pt, for (i, group) in d.works.enumerate() {
  block(sticky: true, above: if i == 0 { 0pt } else { 4mm }, below: 1.9mm, text(size: 8pt, weight: 600, group.title))
  for item in group.items {
    block(above: 0pt, below: 2mm, {
      [#block(sticky: true, below: 0.9mm)[#if item.author != "" [#item.author, ]#if item.url != "" { away(item.url, item.title) } else { item.title }#item.rest]#label("src-" + item.id)]
      label-type(size: 5.6pt, run(item.label))
    })
  }
})
#heading(level: 2)[References in detail]<details>
#small(size: 7.2pt, context {
  let used = (:)
  for it in query(<cited>) {
    let n = str(it.value)
    let at = it.location()
    let sheets = used.at(n, default: ())
    let number = counter(page).at(at).first()
    if sheets == () or sheets.last().at(0) != number { sheets.push((number, at)) }
    used.insert(n, sheets)
  }
  for item in d.references {
    // The pages on which the reference is named: the way back.
    let pages = used.at(str(item.n), default: ((0, <contents>),)).map(((number, at)) => link(at, str(number)))
    block(above: 0pt, below: 1.7mm, grid(
      columns: (6mm, 1fr),
      [#label-type(size: 5.6pt, fill: red)[\[#item.n\]]#label("r-" + str(item.n))],
      {
        block(sticky: true, below: 0.8mm)[#link(label("src-" + item.work), underline(stroke: 0.4pt + red, offset: 0.18em, item.name))#item.text #box(label-type(size: 5.8pt, fill: ink, weight: 500)[p.#h(0.15em)#pages.first()])#pages.slice(1).map(p => [, #label-type(size: 5.8pt, fill: ink, weight: 500, p)]).join()]
        if item.label != () { label-type(size: 5.6pt, run(item.label)) }
      },
    ))
  }
})
]
