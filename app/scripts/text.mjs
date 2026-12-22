// Shared by the data rules of the scripts: a text that is not empty.
export const isText = (v) => typeof v === "string" && v.trim() !== "";
