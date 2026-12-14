import { cloneModel } from './model.js';

export class HistoryStack {
  constructor(limit = 80) {
    this.limit = limit;
    this.undoStack = [];
    this.redoStack = [];
  }

  capture(model) {
    this.undoStack.push(cloneModel(model));
    if (this.undoStack.length > this.limit) this.undoStack.shift();
    this.redoStack.length = 0;
  }

  undo(current) {
    if (!this.undoStack.length) return null;
    const previous = this.undoStack.pop();
    this.redoStack.push(cloneModel(current));
    return previous;
  }

  redo(current) {
    if (!this.redoStack.length) return null;
    const next = this.redoStack.pop();
    this.undoStack.push(cloneModel(current));
    return next;
  }

  get canUndo() { return this.undoStack.length > 0; }
  get canRedo() { return this.redoStack.length > 0; }
}
