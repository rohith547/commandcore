import { type FastifyInstance } from 'fastify';
import { createHmac, timingSafeEqual } from 'crypto';
import { prisma } from '../../db/client';
import { alertService } from '../../alerts/service';
import { jobService } from '../../jobs/service';
import { createLogger } from '../../logger';

const log = createLogger('webhooks');

interface GitHubPushPayload {
  ref?: string;
  repository?: { full_name?: string };
  pusher?: { name?: string };
  commits?: { message?: string }[];
  head_commit?: { message?: string; author?: { name?: string } };
}

interface GitHubPRPayload {
  action?: string;
  pull_request?: { title?: string; number?: number; user?: { login?: string }; merged?: boolean };
  repository?: { full_name?: string };
}

function verifyGithubSignature(payload: string, signature: string, secret: string): boolean {
  try {
    const hmac = createHmac('sha256', secret);
    const digest = `sha256=${hmac.update(payload).digest('hex')}`;
    return timingSafeEqual(Buffer.from(digest), Buffer.from(signature));
  } catch {
    return false;
  }
}

export async function webhookRoutes(app: FastifyInstance): Promise<void> {
  // Generic webhook — POST /webhooks/:source
  app.post<{ Params: { source: string } }>(
    '/webhooks/:source',
    { config: { rawBody: true } },
    async (request, reply) => {
      const { source } = request.params;
      const payload = request.body as Record<string, unknown>;
      // Use raw body bytes for HMAC (accurate) with JSON string fallback
      const rawBody = (request as { rawBody?: string }).rawBody ?? JSON.stringify(payload);

      // GitHub-specific signature verification
      if (source === 'github') {
        const githubSecret = process.env.WEBHOOK_GITHUB_SECRET;
        if (githubSecret) {
          const sig = request.headers['x-hub-signature-256'] as string | undefined;
          if (!sig || !verifyGithubSignature(rawBody, sig, githubSecret)) {
            log.warn({ source }, 'GitHub webhook signature invalid');
            return reply.status(401).send({ error: 'Invalid signature' });
          }
        }
        await handleGitHubEvent(request.headers['x-github-event'] as string | undefined, payload as GitHubPushPayload & GitHubPRPayload);
      } else {
        // Generic: create an alert with the webhook payload
        await alertService.create({
          severity: 'info',
          title: `Webhook from ${source}`,
          message: `Payload: ${rawBody.slice(0, 500)}`,
          source: `webhook:${source}`,
        });
      }

      // Store raw event
      await prisma.webhookEvent.create({
        data: {
          source,
          eventType: (request.headers['x-github-event'] as string | undefined) ?? source,
          payloadJson: rawBody.slice(0, 10000),
          processed: true,
        },
      });

      log.info({ source }, 'Webhook received and processed');
      return reply.status(200).send({ ok: true });
    },
  );

  // List recent webhook events
  app.get('/webhooks', async (_request, reply) => {
    const events = await prisma.webhookEvent.findMany({
      orderBy: { createdAt: 'desc' },
      take: 20,
    });
    return reply.send({ events });
  });
}

async function handleGitHubEvent(
  event: string | undefined,
  payload: GitHubPushPayload & GitHubPRPayload,
): Promise<void> {
  const repo = payload.repository?.full_name ?? 'unknown';

  if (event === 'push') {
    const branch = (payload.ref ?? '').replace('refs/heads/', '');
    const message = payload.head_commit?.message ?? 'no message';
    const author = payload.head_commit?.author?.name ?? payload.pusher?.name ?? 'unknown';
    await alertService.create({
      severity: 'info',
      title: `GitHub Push: ${repo}`,
      message: `Branch: ${branch}\nAuthor: ${author}\nCommit: ${message.slice(0, 100)}`,
      source: 'github',
    });
    if (branch === 'main' || branch === 'master') {
      await jobService.createJob({ actionType: 'run_health_check', triggeredBy: 'github-push', input: {} });
    }
  } else if (event === 'pull_request') {
    const pr = payload.pull_request;
    const action = payload.action ?? 'unknown';
    if (action === 'closed' && pr?.merged) {
      await alertService.create({
        severity: 'info',
        title: `PR Merged: ${repo}`,
        message: `#${pr.number} "${pr.title}" by ${pr.user?.login ?? 'unknown'}`,
        source: 'github',
      });
    }
  } else {
    await alertService.create({
      severity: 'info',
      title: `GitHub Event: ${event ?? 'unknown'}`,
      message: `Repo: ${repo}`,
      source: 'github',
    });
  }
}
