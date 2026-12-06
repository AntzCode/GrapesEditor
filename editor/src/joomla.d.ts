// Joomla's editor API, served through the import map (media/system/js/editors/editor-api.js).
declare module 'editor-api' {
  export class JoomlaEditorDecorator {
    constructor(instance: unknown, type: string, id: string);
    protected instance: any;
    getRawInstance(): unknown;
    getType(): string;
    getId(): string;
    getValue(): string;
    setValue(value: string): this;
    getSelection(): string;
    replaceSelection(value: string): this;
    disable(enable: boolean): this;
  }

  export const JoomlaEditor: {
    register(editor: JoomlaEditorDecorator): void;
    unregister(editor: JoomlaEditorDecorator | string): void;
    get(id: string): JoomlaEditorDecorator | undefined;
    setActive(editor: JoomlaEditorDecorator | string): void;
    getActive(): JoomlaEditorDecorator | undefined;
  };
}

interface JoomlaGlobal {
  getOptions<T = unknown>(key: string, def?: T): T;
  Text: { _(key: string, def?: string): string };
}

declare const Joomla: JoomlaGlobal;
