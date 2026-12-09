// Minimal runtime stand-ins for the parts of the Obsidian API that modules
// under test import. Only types are used from most of them.
export class Component {}
export class TFile {}
export const MarkdownRenderer = {};
export const editorInfoField = {};
export class TFolder {}
export const getAllTags = (): string[] | null => null;
