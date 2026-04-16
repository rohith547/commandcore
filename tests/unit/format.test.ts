import { describe, it, expect } from 'vitest';
import {
  truncate,
  formatDuration,
  formatJobStatus,
  formatDate,
  escapeHtml,
  formatJobLine,
} from '../../src/utils/format';

describe('format utils', () => {
  describe('truncate', () => {
    it('returns string as-is if shorter than max', () => {
      expect(truncate('hello', 10)).toBe('hello');
    });

    it('truncates to max with ellipsis', () => {
      const result = truncate('hello world', 8);
      expect(result).toBe('hello...');
      expect(result.length).toBe(8);
    });

    it('handles exact max length', () => {
      expect(truncate('hello', 5)).toBe('hello');
    });
  });

  describe('formatDuration', () => {
    it('formats milliseconds under a second', () => {
      expect(formatDuration(500)).toBe('500ms');
    });

    it('formats seconds', () => {
      expect(formatDuration(45_000)).toBe('45s');
    });

    it('formats minutes and seconds', () => {
      expect(formatDuration(90_000)).toBe('1m 30s');
    });

    it('formats exact minutes', () => {
      expect(formatDuration(120_000)).toBe('2m');
    });
  });

  describe('formatJobStatus', () => {
    it('formats queued', () => expect(formatJobStatus('queued')).toContain('queued'));
    it('formats running', () => expect(formatJobStatus('running')).toContain('🔄'));
    it('formats success', () => expect(formatJobStatus('success')).toContain('✅'));
    it('formats failed', () => expect(formatJobStatus('failed')).toContain('❌'));
    it('formats cancelled', () => expect(formatJobStatus('cancelled')).toContain('🚫'));
    it('handles unknown status', () => expect(formatJobStatus('weird')).toContain('weird'));
  });

  describe('formatDate', () => {
    it('formats a Date object', () => {
      const d = new Date('2024-01-15T10:30:00Z');
      expect(formatDate(d)).toBeTruthy();
    });

    it('formats an ISO string', () => {
      expect(formatDate('2024-01-15T10:30:00Z')).toBeTruthy();
    });

    it('returns N/A for null', () => {
      expect(formatDate(null)).toBe('N/A');
    });

    it('returns N/A for undefined', () => {
      expect(formatDate(undefined)).toBe('N/A');
    });
  });

  describe('escapeHtml', () => {
    it('escapes angle brackets', () => {
      expect(escapeHtml('<script>')).toBe('&lt;script&gt;');
    });

    it('escapes ampersands', () => {
      expect(escapeHtml('a & b')).toBe('a &amp; b');
    });

    it('escapes quotes', () => {
      expect(escapeHtml('"hello"')).toBe('&quot;hello&quot;');
    });

    it('leaves safe text unchanged', () => {
      expect(escapeHtml('hello world')).toBe('hello world');
    });
  });

  describe('formatJobLine', () => {
    it('produces a one-line summary', () => {
      const line = formatJobLine({
        id: 'abcdef1234567890',
        actionType: 'run_health_check',
        status: 'success',
        createdAt: new Date(),
      });
      expect(line).toContain('abcdef12');
      expect(line).toContain('run_health_check');
      expect(line).toContain('✅');
    });
  });
});
