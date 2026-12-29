// The lines beside a list of steps. A conclusion is joined to the steps it
// follows from by a line that runs down the side of the list: it starts at the
// first of them, takes in the others on its way and ends at the conclusion.
// Two lines that would share a row stand in two columns.

// What stands beside one row in one column: nothing, the start of a line at a
// step, a step taken in on the way, a row passed by, or the end at the conclusion.
export type Rail = "" | "a" | "m" | "v" | "z";

export function rails(rows: { from?: number[] }[]): { cols: number; rows: Rail[][] } {
	const lines: { start: number; end: number; col: number }[] = [];
	const out: Rail[][] = rows.map(() => []);
	let cols = 0;
	rows.forEach((row, end) => {
		if (!row.from?.length) return;
		const from = row.from.map((n) => n - 1);
		const start = Math.min(...from);
		let col = 0;
		while (lines.some((line) => line.col === col && line.start <= end && start <= line.end)) col++;
		lines.push({ start, end, col });
		cols = Math.max(cols, col + 1);
		for (let r = start; r <= end; r++) out[r][col] = r === end ? "z" : r === start ? "a" : from.includes(r) ? "m" : "v";
	});
	return { cols, rows: out.map((row) => Array.from({ length: cols }, (_, col) => row[col] ?? "")) };
}

// A row that both ends one line and starts another has the two a little apart.
export const shift = (row: Rail[], rail: Rail) => (row.includes("z") && row.some((r) => r === "a" || r === "m") ? (rail === "z" ? -1 : rail === "a" || rail === "m" ? 1 : 0) : 0);
