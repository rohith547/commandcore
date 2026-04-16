import { describe, it, expect } from 'vitest';
import { CommandParser } from '../../src/commands/parser';

describe('CommandParser', () => {
  const parser = new CommandParser();

  describe('isCommand', () => {
    it('returns true for slash commands', () => {
      expect(parser.isCommand('/start')).toBe(true);
      expect(parser.isCommand('/health')).toBe(true);
    });

    it('returns false for plain text', () => {
      expect(parser.isCommand('hello')).toBe(false);
      expect(parser.isCommand('run health check')).toBe(false);
    });
  });

  describe('parse', () => {
    it('parses /start with no args', () => {
      const result = parser.parse('/start');
      expect(result).not.toBeNull();
      expect(result!.command).toBe('/start');
      expect(result!.args).toEqual([]);
    });

    it('parses /job with an ID arg', () => {
      const result = parser.parse('/job abc123');
      expect(result).not.toBeNull();
      expect(result!.command).toBe('/job');
      expect(result!.args).toEqual(['abc123']);
    });

    it('parses /run_ai_task with multi-word arg', () => {
      const result = parser.parse('/run_ai_task summarize my logs');
      expect(result).not.toBeNull();
      expect(result!.command).toBe('/run_ai_task');
      expect(result!.args).toEqual(['summarize', 'my', 'logs']);
    });

    it('parses /jobs with status filter', () => {
      const result = parser.parse('/jobs failed');
      expect(result!.command).toBe('/jobs');
      expect(result!.args).toEqual(['failed']);
    });

    it('returns null for unknown command', () => {
      expect(parser.parse('/unknowncmd')).toBeNull();
    });

    it('handles bot username suffix', () => {
      const result = parser.parse('/start@MyBot');
      expect(result).not.toBeNull();
      expect(result!.command).toBe('/start');
    });

    it('returns null for empty string', () => {
      expect(parser.parse('')).toBeNull();
    });

    it('returns null for whitespace-only', () => {
      expect(parser.parse('   ')).toBeNull();
    });
  });

  describe('parseNaturalLanguage', () => {
    it('maps "run health check" to /run_health_check', () => {
      const result = parser.parseNaturalLanguage('run health check');
      expect(result).not.toBeNull();
      expect(result!.command).toBe('/run_health_check');
    });

    it('maps "check health" to /run_health_check', () => {
      const result = parser.parseNaturalLanguage('check health');
      expect(result!.command).toBe('/run_health_check');
    });

    it('maps "show failed jobs" to /jobs with failed arg', () => {
      const result = parser.parseNaturalLanguage('show failed jobs');
      expect(result!.command).toBe('/jobs');
      expect(result!.args).toEqual(['failed']);
    });

    it('maps "fetch latest logs" to /fetch_logs', () => {
      const result = parser.parseNaturalLanguage('fetch latest logs');
      expect(result!.command).toBe('/fetch_logs');
    });

    it('maps "get logs" to /fetch_logs', () => {
      const result = parser.parseNaturalLanguage('get logs');
      expect(result!.command).toBe('/fetch_logs');
    });

    it('maps "send test alert" to /send_test_alert', () => {
      const result = parser.parseNaturalLanguage('send test alert');
      expect(result!.command).toBe('/send_test_alert');
    });

    it('maps "check status" to /status', () => {
      const result = parser.parseNaturalLanguage('check status');
      expect(result!.command).toBe('/status');
    });

    it('returns null for unrecognized text', () => {
      expect(parser.parseNaturalLanguage('tell me a joke')).toBeNull();
    });

    it('returns null when given a command (starts with /)', () => {
      expect(parser.parseNaturalLanguage('/start')).toBeNull();
    });
  });

  describe('sanitizeArgs', () => {
    it('removes dangerous shell characters', () => {
      const result = parser.sanitizeArgs(['hello;world', 'foo|bar', 'baz`cmd`']);
      expect(result).toEqual(['helloworld', 'foobar', 'bazcmd']);
    });

    it('removes empty strings after sanitization', () => {
      const result = parser.sanitizeArgs(['', '   ', 'valid']);
      expect(result).toEqual(['valid']);
    });
  });
});
