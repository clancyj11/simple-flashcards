import { App, FuzzySuggestModal } from "obsidian";
import { availableFilters, filterLabel, ReviewFilter } from "../filter";

/** Pick a folder or tag to review. */
export class FilterModal extends FuzzySuggestModal<ReviewFilter> {
  private onPick: (f: ReviewFilter) => void;

  constructor(app: App, onPick: (f: ReviewFilter) => void) {
    super(app);
    this.onPick = onPick;
    this.setPlaceholder("Review cards in a folder or with a tag…");
  }

  getItems(): ReviewFilter[] {
    return availableFilters(this.app);
  }

  getItemText(item: ReviewFilter): string {
    return item.kind === "folder" ? `Folder: ${filterLabel(item)}` : `Tag: ${filterLabel(item)}`;
  }

  onChooseItem(item: ReviewFilter): void {
    this.onPick(item);
  }
}
