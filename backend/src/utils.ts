import type { Response } from "express";

export function shift(date: string, days: number) {
    const time = Date.parse(date) + days * 86400000;
    return new Date(time).toISOString().slice(0, 10);
}
export function dates(from: string, to: string) {
    const count = (Date.parse(to) - Date.parse(from)) / 86400000 + 1;
    return Array.from({ length: count }, (_, i) => shift(from, i));
}
export function windows(end: string) {
    return {
        current: { from: shift(end, -6), to: end },
        previous: { from: shift(end, -13), to: shift(end, -7) },
    };
}
export function csv(res: Response, dataset: string, rows: object[]) {
    const columns = Object.keys(rows[0] ?? {});
    function encode(value: unknown) {
        const str = typeof value === "object" && value != null ? JSON.stringify(value) : String(value ?? "");
        return '"' + str.replaceAll('"', '""') + '"';
    }
    const lines = rows.map((row) => columns.map((c) => encode(Reflect.get(row, c))).join(","));
    return res
        .attachment(dataset + ".csv")
        .type("text/csv")
        .send([columns.join(","), ...lines].join("\r\n"));
}
