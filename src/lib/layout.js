// Where the boxes of the chart stand. Inlined into every page by Chart.astro,
// and run by test/layout.mjs for everything that can be selected, so it knows
// nothing of the page and is written for old browsers.
//
// Every state of the chart has places at rest: the boxes under one statement
// one below the other, each as high as the trees above it allow at every depth,
// the statement level with the middle of the first and last of its own form.
// The boxes that come in for a selection are set beside the box they hang
// under, and the others give way by as little as these rules ask:
//
// - boxes at one depth keep their order and the room between them;
// - a statement stands between the first and the last step of its own form, so
//   that one which rests on a single box is level with it, and the entries
//   beside the argument hang under them;
// - the lines of two statements never share a stretch of the paper;
// - what comes in for one selection stays together;
// - the box that the pointer came to stays where the pointer found it.
//
// A layout depends on what is selected and on that one place alone, never on
// what was selected before.
//
// `cells` has for each box its parent (-1 for none), its column (`part`, on a
// box without a parent), whether it is a premise without an argument (`leaf`) or
// belongs to an entry beside the main form (`other`), and the form it is a step
// of (`own`). `data` is the shape of a box and the states, as in Chart.astro.
// `roomy` says whether something can be selected on the screens of the landing
// page, which then keep room for it.
function chartLayout(cells, data, roomy) {
	var W = data.shape[0];
	var H = data.shape[1];
	var across = data.shape[2];
	var down = data.shape[3];
	var apart = data.shape[4];
	var gap = data.shape[5];
	var row = H + down;
	var kept = {};
	function keep(name, state, bare, make) {
		var key = name + state + (bare ? "b" : "");
		if (!kept[key]) kept[key] = make();
		return kept[key];
	}
	function owner(form) {
		return (form || "").split("~")[0];
	}

	// The box that a box supports in a state of the chart.
	function above(state, i) {
		var up = data.steps[state].up;
		return up && up[i] !== undefined ? up[i] : cells[i].parent;
	}

	// The boxes that are in. Without a selection: those of the state, and where the entries beside the arguments are left
	// out (`bare`), none of an entry. A selected argument brings in its entries and its premises without an argument, a
	// selected entry its own premises as well.
	function members(state, bare, form) {
		var base = data.steps[state].at;
		var mine = owner(form);
		var inn = [];
		for (var i = 0; i < cells.length; i++) {
			inn[i] = Boolean(base[i]);
			for (var j = i; bare && inn[i] && j >= 0; j = above(state, j)) if (cells[j].other && owner(cells[j].own) !== mine) inn[i] = false;
		}
		for (var l = 0; mine && l < cells.length; l++) if (cells[l].leaf) inn[l] = (cells[l].own === mine || cells[l].own === form) && inn[above(state, l)] === true;
		return inn;
	}

	// Of the boxes under a statement those of its own form, or all where it has none of its own.
	function steps(n, kids) {
		var own = kids.filter(function (kid) {
			return !cells[kid].other || cells[n].other;
		});
		return own.length ? own : kids;
	}

	// Sets the boxes that are in, each under the box it supports: the kids of every box in order, the boxes without a
	// parent, how far each tree reaches up and down by depth, and how far each box stands from the one it supports.
	function tidy(inn, state) {
		var kids = [];
		var roots = [];
		var reach = [];
		var shift = [];
		for (var a = 0; a < cells.length; a++) kids[a] = [];
		for (var b = 0; b < cells.length; b++) {
			if (!inn[b]) continue;
			if (above(state, b) >= 0) kids[above(state, b)].push(b);
			else roots.push(b);
		}
		var place = function (n) {
			var list = kids[n];
			var lowest = [];
			var tops = [];
			for (var j = 0; j < list.length; j++) {
				place(list[j]);
				var mine = reach[list[j]];
				var y = j > 0 ? -Infinity : 0;
				for (var d = 0; j > 0 && d < mine.length; d++) if (lowest[d] !== undefined) y = Math.max(y, lowest[d] + down - mine[d][0]);
				tops.push(y);
				for (var e = 0; e < mine.length; e++) lowest[e] = Math.max(lowest[e] === undefined ? -Infinity : lowest[e], y + mine[e][1]);
			}
			// Level with the middle of the steps of its own form; the entries beside the argument hang under them.
			var core = steps(n, list);
			var middle = list.length ? (tops[list.indexOf(core[0])] + tops[list.indexOf(core[core.length - 1])]) / 2 : 0;
			reach[n] = [[-H / 2, H / 2]];
			for (var k = 0; k < list.length; k++) {
				shift[list[k]] = tops[k] - middle;
				var theirs = reach[list[k]];
				for (var f = 0; f < theirs.length; f++) {
					var have = reach[n][f + 1];
					var high = theirs[f][0] + shift[list[k]];
					var low = theirs[f][1] + shift[list[k]];
					reach[n][f + 1] = have ? [Math.min(have[0], high), Math.max(have[1], low)] : [high, low];
				}
			}
		};
		for (var r = 0; r < roots.length; r++) place(roots[r]);
		return { kids: kids, roots: roots, reach: reach, shift: shift };
	}
	// How far a tree reaches above and below the middle of its first box.
	function ends(reach) {
		var out = [Infinity, -Infinity];
		for (var d = 0; d < reach.length; d++) out = [Math.min(out[0], reach[d][0]), Math.max(out[1], reach[d][1])];
		return out;
	}

	// The arguments and entries that bring boxes in when they are selected.
	var forms = [];
	(function () {
		var seen = {};
		for (var i = 0; i < cells.length; i++) {
			if (!cells[i].other && !cells[i].leaf) continue;
			var names = [owner(cells[i].own), cells[i].own];
			for (var n = 0; n < 2; n++)
				if (names[n] && !seen[names[n]]) {
					seen[names[n]] = true;
					forms.push(names[n]);
				}
		}
	})();

	// The columns of a state, from the left edge of each, and the size of the state. A column is as wide as its deepest tree
	// gets with any one thing selected, so that nothing selected reaches into the column before it.
	function extent(state, bare) {
		return keep("extent", state, bare, function () {
			var set = tidy(members(state, bare, ""), state);
			var deepest = {};
			for (var o = 0; (roomy || bare) && o < forms.length; o++) {
				var more = tidy(members(state, bare, forms[o]), state);
				for (var w = 0; w < more.roots.length; w++) deepest[more.roots[w]] = Math.max(deepest[more.roots[w]] || 0, more.reach[more.roots[w]].length);
			}
			var columns = [];
			var left = 0;
			var height = 0;
			for (var c = 0; c < data.steps[state].columns.length; c++) {
				var part = data.steps[state].columns[c][0];
				var deep = 0;
				var y = 0;
				for (var r = 0; r < set.roots.length; r++) {
					if (cells[set.roots[r]].part !== part) continue;
					var tree = set.reach[set.roots[r]];
					deep = Math.max(deep, tree.length, deepest[set.roots[r]] || 0);
					y += ends(tree)[1] - ends(tree)[0] + apart;
				}
				if (!deep) continue;
				var width = deep * (W + across) - across;
				columns.push([part, left, width]);
				height = Math.max(height, y - apart);
				left += width + gap;
			}
			return { columns: columns, size: [left - gap, height] };
		});
	}

	// The places of a state at rest: each tree against the right edge of its column, one tree under the other.
	function still(state, bare) {
		return keep("still", state, bare, function () {
			var set = tidy(members(state, bare, ""), state);
			var columns = extent(state, bare).columns;
			var at = [];
			for (var a = 0; a < cells.length; a++) at[a] = 0;
			var put = function (n, x, middle) {
				at[n] = [+x.toFixed(2), +(middle - H / 2).toFixed(2)];
				for (var j = 0; j < set.kids[n].length; j++) put(set.kids[n][j], x - W - across, middle + set.shift[set.kids[n][j]]);
			};
			for (var c = 0; c < columns.length; c++) {
				var y = 0;
				for (var r = 0; r < set.roots.length; r++) {
					if (cells[set.roots[r]].part !== columns[c][0]) continue;
					var end = ends(set.reach[set.roots[r]]);
					put(set.roots[r], columns[c][1] + columns[c][2] - W, y - end[0]);
					y += end[1] - end[0] + apart;
				}
			}
			return at;
		});
	}

	// One column with a form selected: its boxes, where each would stand, and the rules, each as [upper box, lower box, least
	// distance from the one down to the other]. Two boxes that do not exist stand for the top and the foot of the room.
	var roof = cells.length;
	var floor = cells.length + 1;
	function column(state, bare, form, part) {
		var rest = still(state, bare);
		var set = tidy(members(state, bare, form), state);
		var out = { list: [], rules: [], goal: [], x: [], rest: rest, grown: false, under: [], shift: set.shift };
		// By depth: the last box and its tree; and the statement that the last lines lead to with the last box joined to it.
		var last = [];
		var lines = [];
		var walk = function (n, deep, root, x, middle) {
			out.list.push(n);
			out.x[n] = x;
			out.goal[n] = rest[n] ? rest[n][1] : middle;
			out.under[n] = above(state, n);
			if (!rest[n]) out.grown = true;
			if (last[deep]) out.rules.push([last[deep][0], n, last[deep][1] === root ? row : row + down]);
			else out.rules.push([roof, n, 0]);
			last[deep] = [n, root];
			var kids = set.kids[n];
			if (!kids.length) return;
			var first = kids[0];
			var end = kids[kids.length - 1];
			var core = steps(n, kids);
			out.rules.push([core[0], n, 0], [n, core[core.length - 1], 0]);
			if (lines[deep]) out.rules.push([lines[deep][1], n, H], [lines[deep][0], first, H]);
			lines[deep] = [n, end];
			// A box that comes in with nothing under it stands directly below the one before it: nothing can come between them.
			for (var s = 1; s < kids.length; s++) if (!rest[kids[s]] && !set.kids[kids[s]].length) out.rules.push([kids[s], kids[s - 1], -row]);
			for (var k = 0; k < kids.length; k++) walk(kids[k], deep + 1, root, +(x - W - across).toFixed(2), out.goal[n] + set.shift[kids[k]]);
		};
		for (var r = 0; r < set.roots.length; r++) if (cells[set.roots[r]].part === part) walk(set.roots[r], 0, set.roots[r], rest[set.roots[r]][0], 0);
		for (var d = 0; d < last.length; d++) out.rules.push([last[d][0], floor, H]);
		return out;
	}
	// The room that the boxes of a column need above one box and below it, down to the top of the last.
	function needs(set, box) {
		var over = [];
		var under = [];
		over[box] = under[box] = 0;
		for (var again = true; again; ) {
			again = false;
			for (var r = 0; r < set.rules.length; r++) {
				var down = set.rules[r];
				if (under[down[0]] !== undefined && !(under[down[1]] >= under[down[0]] + down[2])) {
					under[down[1]] = under[down[0]] + down[2];
					again = true;
				}
				var up = set.rules[set.rules.length - 1 - r];
				if (over[up[1]] !== undefined && !(over[up[0]] >= over[up[1]] + up[2])) {
					over[up[0]] = over[up[1]] + up[2];
					again = true;
				}
			}
		}
		return [over[roof] || 0, under[floor] || H];
	}

	// From which height to which the boxes of a state can stand. The chart is fitted to that room once and never moves or
	// changes its size after. The room comes from the build, worked out by room() below.
	function span(state, bare) {
		return keep("span", state, bare, function () {
			return (roomy || bare) && data.rooms ? data.rooms[state + (bare ? "b" : "")] : bounds(still(state, bare));
		});
	}
	function bounds(at) {
		var out = [Infinity, -Infinity];
		for (var i = 0; i < at.length; i++) if (at[i]) out = [Math.min(out[0], at[i][1]), Math.max(out[1], at[i][1] + H)];
		return out;
	}
	// The room of a state, large enough for the pointer to come to every box from everything that can be read, or straight
	// from any other box, and find the box still where it was. It takes too long to be worked out on a page.
	function room(state, bare) {
		var everywhere = [-1e6, 1e6];
		var out = bounds(still(state, bare));
		// What each box needs above and below it when the pointer comes to it.
		var need = {};
		var wants = function (i) {
			if (!need[i]) {
				need[i] = [0, H];
				for (var c = 0; c < data.steps[state].columns.length; c++) {
					var set = column(state, bare, cells[i].show, data.steps[state].columns[c][0]);
					if (set.goal[i] !== undefined) need[i] = needs(set, i);
				}
			}
			return need[i];
		};
		var take = function (at) {
			var ends = bounds(at);
			out = [Math.min(out[0], ends[0]), Math.max(out[1], ends[1])];
			for (var i = 0; i < at.length; i++) if (at[i]) out = [Math.min(out[0], at[i][1] - wants(i)[0]), Math.max(out[1], at[i][1] + wants(i)[1])];
		};
		var rest = still(state, bare);
		take(rest);
		for (var f = 0; f < forms.length; f++) if (bare) take(lay(state, bare, forms[f], null, everywhere));
		for (var i = 0; i < rest.length; i++) if (rest[i]) take(lay(state, bare, cells[i].show, { i: i, y: rest[i][1] }, everywhere));
		return [+out[0].toFixed(2), +out[1].toFixed(2)];
	}

	// The places of all boxes with a form selected, an argument or an entry. `pin` is the box that the pointer came to (`i`)
	// and the height at which it was found (`y`). `paper` is how far the boxes may go up and down on the window at hand, where
	// that is further than the room of the state.
	function lay(state, bare, form, pin, paper) {
		var at = still(state, bare).slice();
		var room = null;
		for (var c = 0; c < data.steps[state].columns.length; c++) {
			var set = column(state, bare, form, data.steps[state].columns[c][0]);
			var pinned = Boolean(pin) && set.goal[pin.i] !== undefined;
			if (!set.grown && !(pinned && pin.y !== set.goal[pin.i])) continue;
			if (!room) room = span(state, bare);
			if (paper) room = [Math.min(room[0], paper[0]), Math.max(room[1], paper[1])];
			var y = settle(set, room, pinned ? pin : null);
			for (var n = 0; n < set.list.length; n++) at[set.list[n]] = [set.x[set.list[n]], +y[set.list[n]].toFixed(2)];
		}
		return at;
	}
	// The boxes that come in keep together, and to the box they hang under wherever that box has come to stand. Where the
	// pointer holds one of them, the others keep to that one. So the places are looked for again from there until they no
	// longer change.
	function settle(set, room, pin) {
		var y = nearest(set, room, pin);
		// For a box, the one under it that is held by the pointer or has a held box further on.
		var held = [];
		for (var h = pin ? pin.i : -1; h >= 0 && !set.rest[h] && set.under[h] >= 0; h = set.under[h]) held[set.under[h]] = h;
		for (var turn = 0; turn < 30; turn++) {
			var most = 0;
			for (var i = 0; i < set.list.length; i++) {
				var n = set.list[i];
				if (set.rest[n] || set.under[n] < 0 || (pin && n === pin.i)) continue;
				var by = held[set.under[n]];
				var goal = y[set.under[n]] + set.shift[n];
				if (by === n) goal = y[held[n]] - set.shift[held[n]];
				else if (by !== undefined) goal = y[by] + set.shift[n] - set.shift[by];
				most = Math.max(most, Math.abs(goal - set.goal[n]));
				set.goal[n] = goal;
			}
			if (most < 0.02) break;
			y = nearest(set, room, pin);
		}
		return y;
	}
	// The nearest places to those wanted that keep every rule (Hildreth's method): a rule that is broken moves its two boxes
	// apart, and gives back what turns out not to be needed. The rules are gone through downwards and upwards in turn, since
	// a push passes along a whole column.
	function nearest(set, room, pin) {
		var rules = set.rules;
		var y = set.goal.slice();
		// How easily a box gives way: one that comes in more easily than one that was there, the pinned box not at all.
		var ease = [];
		for (var i = 0; i < set.list.length; i++) ease[set.list[i]] = set.rest[set.list[i]] ? 1 : 4;
		y[roof] = room[0];
		y[floor] = room[1];
		ease[roof] = ease[floor] = 0;
		if (pin) {
			var need = needs(set, pin.i);
			y[pin.i] = Math.max(room[0] + need[0], Math.min(room[1] - need[1], pin.y));
			ease[pin.i] = 0;
		}
		var push = [];
		for (var p = 0; p < rules.length; p++) push[p] = 0;
		for (var turn = 0; turn < 1500; turn++) {
			var most = 0;
			for (var r = 0; r < rules.length; r++) {
				var k = turn % 2 ? rules.length - 1 - r : r;
				var a = rules[k][0];
				var b = rules[k][1];
				var give = ease[a] + ease[b];
				if (!give) continue;
				var by = Math.max(-push[k], (rules[k][2] - y[b] + y[a]) / give);
				if (!by) continue;
				push[k] += by;
				y[a] -= by * ease[a];
				y[b] += by * ease[b];
				most = Math.max(most, Math.abs(by) * give);
			}
			if (most < 0.004) break;
		}
		return exact(set, y, ease);
	}
	// Takes away what little a search that stops before its end leaves broken: every box is brought between the highest and the
	// lowest place that the boxes which may not move allow, and then up as far as the box below it asks.
	function exact(set, y, ease) {
		var rules = set.rules;
		var high = [];
		var low = [];
		var boxes = set.list.concat([roof, floor]);
		for (var i = 0; i < boxes.length; i++) {
			high[boxes[i]] = ease[boxes[i]] ? -Infinity : y[boxes[i]];
			low[boxes[i]] = ease[boxes[i]] ? Infinity : y[boxes[i]];
		}
		var least = 1e-6;
		for (var again = true; again; ) {
			again = false;
			for (var r = 0; r < rules.length; r++) {
				var down = rules[r];
				if (ease[down[1]] && high[down[0]] + down[2] > high[down[1]] + least) {
					high[down[1]] = high[down[0]] + down[2];
					again = true;
				}
				var up = rules[rules.length - 1 - r];
				if (ease[up[0]] && low[up[1]] - up[2] < low[up[0]] - least) {
					low[up[0]] = low[up[1]] - up[2];
					again = true;
				}
			}
		}
		for (var b = 0; b < boxes.length; b++) y[boxes[b]] = Math.max(high[boxes[b]], Math.min(low[boxes[b]], y[boxes[b]]));
		for (var more = true; more; ) {
			more = false;
			for (var k = rules.length - 1; k >= 0; k--) {
				var to = y[rules[k][1]] - rules[k][2];
				if (!ease[rules[k][0]] || y[rules[k][0]] <= to + least) continue;
				y[rules[k][0]] = to;
				more = true;
			}
		}
		return y;
	}

	return { above: above, members: members, extent: extent, still: still, span: span, room: room, lay: lay, forms: forms };
}
