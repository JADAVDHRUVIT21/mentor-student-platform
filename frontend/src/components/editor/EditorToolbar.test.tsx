import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { EditorToolbar } from './EditorToolbar';
import { DEFAULT_EDITOR_PREFERENCES, normalizeEditorFontSize, normalizeEditorPreferences } from '../../types/editor';
import type { EditorToolbarProps } from '../../types/editor';
function renderToolbar(overrides: Partial<EditorToolbarProps> = {}) {
    const props: EditorToolbarProps = {
        fileName: 'main.py', language: 'python', preferences: { ...DEFAULT_EDITOR_PREFERENCES },
        connectionStatus: 'connected', syncStatus: 'synced', saveStatus: 'saved', onlineCount: 2,
        readOnly: false, canSave: true, canDownload: true, canViewSnapshots: true,
        onSave: vi.fn(), onDownload: vi.fn(), onViewSnapshots: vi.fn(), onResynchronize: vi.fn(),
        onFontSizeChange: vi.fn(), onWordWrapChange: vi.fn(), onMinimapChange: vi.fn(),
        onFullscreenToggle: vi.fn(), onResetPreferences: vi.fn(), ...overrides,
    };
    return {
        ...render(<EditorToolbar {...props}/>), props
    };
}
function button(name: string): HTMLElement {
    return screen.getByRole('button', { name });
}
function settings(): ReturnType<typeof within> {
    fireEvent.click(button('Editor settings'));
    return within(screen.getByRole('menu'));
}
describe('EditorToolbar rendering', () => {
    it.each([['main.py', 'python', 'Python'], ['main.js', 'javascript', 'JavaScript']] as const)('renders %s', (fileName, language, label) => {
        renderToolbar({
            fileName, language
        });
        expect(screen.getByRole('group', { name: 'Collaborative editor toolbar' })).toBeInTheDocument();
        expect(screen.getByText(fileName)).toBeInTheDocument();
        expect(screen.getByText(label)).toBeInTheDocument();
    });
    it.each([
        [2, 2], [2.8, 2], [-5, 0], [NaN, 0], [Infinity, 0]
    ])('normalizes participants %s', (onlineCount, expected) => {
        renderToolbar({ onlineCount });
        expect(screen.getByLabelText(`${expected} participants online`)).toBeInTheDocument();
    });
    it.each([true, false])('read only: %s', readOnly => {
        renderToolbar({ readOnly });
        expect(screen.getByRole('group', { name: 'Collaborative editor toolbar' })).toHaveAttribute('data-read-only', String(readOnly));
        if (readOnly)
            expect(screen.getByText('Read only')).toBeInTheDocument();
        else
            expect(screen.queryByText('Read only')).not.toBeInTheDocument();
    });
    it('applies custom class', () => {
        renderToolbar({ className: 'custom-editor-toolbar' });
        expect(screen.getByRole('group', { name: 'Collaborative editor toolbar' })).toHaveClass('custom-editor-toolbar');
    });
});
describe('Status indicators', () => {
    it.each([
        ['connected', 'Connected'], ['connecting', 'Connecting'], ['reconnecting', 'Reconnecting'], ['disconnected', 'Disconnected'], ['error', 'Connection error']
    ] as const)('connection %s', (connectionStatus, label) => {
        renderToolbar({ connectionStatus });
        expect(screen.getByRole('status', { name: `Connection: ${label}` })).toBeInTheDocument();
    });
    it.each([
        ['idle', 'Not synced'], ['syncing', 'Syncing'], ['synced', 'Synced'], ['out_of_sync', 'Out of sync'], ['error', 'Sync error']
    ] as const)('sync %s', (syncStatus, label) => {
        renderToolbar({ syncStatus });
        expect(screen.getByRole('status', { name: `Synchronization: ${label}` })).toBeInTheDocument();
    });
    it.each([
        ['idle', 'Not saved'], ['saving', 'Saving'], ['saved', 'Saved'], ['unsaved', 'Unsaved changes'], ['error', 'Save failed']
    ] as const)('save %s', (saveStatus, label) => {
        renderToolbar({ saveStatus });
        expect(screen.getByRole('status', { name: `Save status: ${label}` })).toBeInTheDocument();
    });
    const cases: [
        Partial<EditorToolbarProps>,
        string
    ][] = [[{ hasPendingUpdates: true }, 'Unsaved changes'], [{ isSaving: true }, 'Saving'], [{
                saveStatus: 'error', hasPendingUpdates: true
            }, 'Save failed']];
    it.each(cases)('save precedence %j', (overrides, label) => {
        renderToolbar(overrides);
        expect(screen.getByRole('status', { name: `Save status: ${label}` })).toBeInTheDocument();
    });
});
type Action = 'onSave' | 'onDownload' | 'onViewSnapshots' | 'onResynchronize' | 'onFullscreenToggle';
function actionTests(label: string, action: Action, cases: [
    string,
    Partial<EditorToolbarProps>
][]) {
    describe(label, () => {
        it('calls callback', () => { const callback = vi.fn(); renderToolbar({ [action]: callback }); expect(button(label)).toBeEnabled(); fireEvent.click(button(label)); expect(callback).toHaveBeenCalledTimes(1); });
        it.each(cases)('disabled: %s', (_name, overrides) => { const callback = vi.fn(); renderToolbar({
            ...overrides, [action]: callback
        }); expect(button(label)).toBeDisabled(); fireEvent.click(button(label)); expect(callback).not.toHaveBeenCalled(); });
        it('disabled without callback', () => { renderToolbar({ [action]: undefined }); expect(button(label)).toBeDisabled(); });
    });
}
actionTests('Save document', 'onSave', [
    ['permission', { canSave: false }], ['read only', { readOnly: true }], ['loading', { isLoading: true }], ['saving', { isSaving: true }], ['save status', { saveStatus: 'saving' }], ['offline', { connectionStatus: 'disconnected' }], ['reconnecting', { connectionStatus: 'reconnecting' }], ['syncing', { syncStatus: 'syncing' }], ['out of sync', { syncStatus: 'out_of_sync' }], ['pending', { hasPendingUpdates: true }]
]);
actionTests('Download source code', 'onDownload', [
    ['permission', { canDownload: false }], ['loading', { isLoading: true }], ['downloading', { isDownloading: true }], ['offline', { connectionStatus: 'disconnected' }], ['out of sync', { syncStatus: 'out_of_sync' }], ['pending', { hasPendingUpdates: true }]
]);
actionTests('View document snapshots', 'onViewSnapshots', [['permission', { canViewSnapshots: false }], ['loading', { isLoading: true }]]);
actionTests('Resynchronize document', 'onResynchronize', [
    ['offline', { connectionStatus: 'disconnected' }], ['loading', { isLoading: true }], ['syncing', { syncStatus: 'syncing' }], ['saving', { isSaving: true }]
]);
actionTests('Enter fullscreen', 'onFullscreenToggle', []);
it('allows authorized read-only downloads and snapshots', () => { renderToolbar({ readOnly: true }); expect(button('Download source code')).toBeEnabled(); expect(button('View document snapshots')).toBeEnabled(); });
it('exits fullscreen', () => { const callback = vi.fn(); renderToolbar({
    isFullscreen: true, onFullscreenToggle: callback
}); fireEvent.click(button('Exit fullscreen')); expect(callback).toHaveBeenCalledTimes(1); });
describe('Settings', () => {
    it('opens menu', () => { renderToolbar(); expect(settings().getByText('Editor Preferences')).toBeInTheDocument(); expect(button('Editor settings')).toHaveAttribute('aria-expanded', 'true'); });
    it('disabled without callbacks', () => { renderToolbar({
        onFontSizeChange: undefined, onWordWrapChange: undefined, onMinimapChange: undefined, onResetPreferences: undefined
    }); expect(button('Editor settings')).toBeDisabled(); });
    it.each([['increase', 15], ['decrease', 13]] as const)('%s font', (direction, expected) => { const callback = vi.fn(); renderToolbar({ onFontSizeChange: callback }); fireEvent.click(settings().getByRole('menuitem', { name: new RegExp(`${direction} font size`, 'i') })); expect(callback).toHaveBeenCalledExactlyOnceWith(expected); });
    it.each([[24, 'increase'], [10, 'decrease']] as const)('font limit %s', (fontSize, direction) => { const callback = vi.fn(); renderToolbar({
        preferences: {
            ...DEFAULT_EDITOR_PREFERENCES, fontSize
        }, onFontSizeChange: callback
    }); const item = settings().getByRole('menuitem', { name: new RegExp(`${direction} font size`, 'i') }); expect(item).toBeDisabled(); fireEvent.click(item); expect(callback).not.toHaveBeenCalled(); });
    it('disables font controls without callback', () => { renderToolbar({ onFontSizeChange: undefined }); const menu = settings(); expect(menu.getByRole('menuitem', { name: /increase font size/i })).toBeDisabled(); expect(menu.getByRole('menuitem', { name: /decrease font size/i })).toBeDisabled(); });
    it.each([false, true])('word wrap %s', wordWrap => { const callback = vi.fn(); renderToolbar({
        preferences: {
            ...DEFAULT_EDITOR_PREFERENCES, wordWrap
        }, onWordWrapChange: callback
    }); const item = settings().getByRole('menuitemcheckbox', { name: /word wrap/i }); expect(item).toHaveAttribute('aria-checked', String(wordWrap)); fireEvent.click(item); expect(callback).toHaveBeenCalledExactlyOnceWith(!wordWrap); });
    it.each([false, true])('minimap %s', showMinimap => { const callback = vi.fn(); renderToolbar({
        preferences: {
            ...DEFAULT_EDITOR_PREFERENCES, showMinimap
        }, onMinimapChange: callback
    }); const item = settings().getByRole('menuitemcheckbox', { name: /minimap/i }); expect(item).toHaveAttribute('aria-checked', String(showMinimap)); fireEvent.click(item); expect(callback).toHaveBeenCalledExactlyOnceWith(!showMinimap); });
    it('disables word wrap without callback', () => { renderToolbar({ onWordWrapChange: undefined }); expect(settings().getByRole('menuitemcheckbox', { name: /word wrap/i })).toBeDisabled(); });
    it('disables minimap without callback', () => { renderToolbar({ onMinimapChange: undefined }); expect(settings().getByRole('menuitemcheckbox', { name: /minimap/i })).toBeDisabled(); });
    it('resets and closes menu', () => { const callback = vi.fn(); renderToolbar({ onResetPreferences: callback }); fireEvent.click(settings().getByRole('menuitem', { name: /reset preferences/i })); expect(callback).toHaveBeenCalledTimes(1); expect(screen.queryByRole('menu')).not.toBeInTheDocument(); expect(button('Editor settings')).toHaveAttribute('aria-expanded', 'false'); });
    it('disables reset without callback', () => { renderToolbar({ onResetPreferences: undefined }); expect(settings().getByRole('menuitem', { name: /reset preferences/i })).toBeDisabled(); });
});
describe('Keyboard and accessibility', () => {
    it('labels all actions', () => {
        renderToolbar();
        for (const label of [
            'Save document', 'Download source code', 'View document snapshots', 'Resynchronize document', 'Editor settings', 'Enter fullscreen'
        ])
            expect(button(label)).toBeInTheDocument();
    });
    it('opens with ArrowDown', () => { renderToolbar(); fireEvent.keyDown(button('Editor settings'), { key: 'ArrowDown' }); expect(screen.getByRole('menuitem', { name: /increase font size/i })).toHaveFocus(); });
    it('moves focus', () => { renderToolbar(); const menu = settings(); const first = menu.getByRole('menuitem', { name: /increase font size/i }); expect(first).toHaveFocus(); fireEvent.keyDown(first, { key: 'ArrowDown' }); expect(menu.getByRole('menuitem', { name: /decrease font size/i })).toHaveFocus(); });
    it('skips disabled items', () => { renderToolbar({ preferences: {
            ...DEFAULT_EDITOR_PREFERENCES, fontSize: 24
        } }); expect(settings().getByRole('menuitem', { name: /decrease font size/i })).toHaveFocus(); });
    it('Escape restores focus', () => { renderToolbar(); settings(); fireEvent.keyDown(screen.getByRole('menu'), { key: 'Escape' }); expect(screen.queryByRole('menu')).not.toBeInTheDocument(); expect(button('Editor settings')).toHaveFocus(); });
    it('updates on rerender', () => { const { props, rerender } = renderToolbar(); expect(button('Save document')).toBeEnabled(); rerender(<EditorToolbar {...props} connectionStatus="disconnected" syncStatus="out_of_sync" readOnly/>); expect(button('Save document')).toBeDisabled(); expect(screen.getByRole('status', { name: 'Connection: Disconnected' })).toBeInTheDocument(); expect(screen.getByText('Read only')).toBeInTheDocument(); });
});
describe('Preference utilities', () => {
    it.each([
        [14, 14], [5, 10], [30, 24], [14.6, 15], [NaN, 14], [Infinity, 14], [-Infinity, 14]
    ])('normalizes %s to %s', (input, expected) => { expect(normalizeEditorFontSize(input)).toBe(expected); });
    it('defaults', () => { expect(normalizeEditorPreferences({})).toEqual({
        fontSize: 14, wordWrap: false, showMinimap: false
    }); });
    it('partial preferences', () => { expect(normalizeEditorPreferences({
        fontSize: 100, wordWrap: true
    })).toEqual({
        fontSize: 24, wordWrap: true, showMinimap: false
    }); });
    it('valid preferences', () => { expect(normalizeEditorPreferences({
        fontSize: 18, wordWrap: true, showMinimap: true
    })).toEqual({
        fontSize: 18, wordWrap: true, showMinimap: true
    }); });
    it('does not mutate', () => { const input = Object.freeze({
        fontSize: 50, wordWrap: true, showMinimap: false
    }); const result = normalizeEditorPreferences(input); expect(result.fontSize).toBe(24); expect(input.fontSize).toBe(50); expect(result).not.toBe(input); });
});
