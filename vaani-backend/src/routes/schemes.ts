import { Router, Request, Response } from 'express';
import { ISchemeStore } from '../services/schemes/SchemeStore';
import { SchemeMatcher } from '../services/eligibility/SchemeMatcher';
import { UserContext, LanguageCode, VaaniIntent } from '../types';

export function createSchemeRoutes(
  schemeStore: ISchemeStore,
  schemeMatcher: SchemeMatcher
): Router {
  const router = Router();

  /**
   * GET /api/v1/schemes
   * List all schemes with optional filters
   */
  router.get('/', async (req: Request, res: Response) => {
    try {
      const schemes = await schemeStore.listSchemes({
        category: req.query.category as any,
        region: req.query.region as string,
        status: req.query.status as any,
        language: req.query.language as LanguageCode,
        limit: parseInt(req.query.limit as string) || 50,
      });

      res.json({ schemes });
    } catch (error) {
      console.error('List schemes error:', error);
      res.status(500).json({ message: 'Internal server error' });
    }
  });

  /**
   * GET /api/v1/schemes/:id
   * Get a specific scheme
   */
  router.get('/:id', async (req: Request, res: Response) => {
    try {
      const scheme = await schemeStore.getScheme(req.params.id);

      if (!scheme) {
        return res.status(404).json({ message: 'Scheme not found' });
      }

      res.json({ scheme });
    } catch (error) {
      console.error('Get scheme error:', error);
      res.status(500).json({ message: 'Internal server error' });
    }
  });

  /**
   * POST /api/v1/schemes/evaluate
   * Evaluate user eligibility for schemes
   * 
   * Body: { userContext: UserContext, intent?: VaaniIntent, limit?: number }
   */
  router.post('/evaluate', async (req: Request, res: Response) => {
    try {
      const { userContext, intent, limit } = req.body;

      if (!userContext) {
        return res.status(400).json({
          message: 'Missing required field: userContext',
        });
      }

      const rankedSchemes = await schemeMatcher.findMatchingSchemes(
        userContext as UserContext,
        {
          intent: intent as VaaniIntent,
          limit: limit || 10,
        }
      );

      res.json({
        results: rankedSchemes.map(rs => ({
          schemeId: rs.scheme.id,
          schemeName: rs.scheme.name,
          rank: rs.rank,
          eligibilityResult: rs.eligibilityResult,
          rankFactors: rs.rankFactors,
        })),
        total: rankedSchemes.length,
      });
    } catch (error) {
      console.error('Evaluate schemes error:', error);
      res.status(500).json({ message: 'Internal server error' });
    }
  });

  /**
   * POST /api/v1/schemes/:id/evaluate
   * Evaluate user eligibility for a specific scheme
   */
  router.post('/:id/evaluate', async (req: Request, res: Response) => {
    try {
      const { userContext } = req.body;

      if (!userContext) {
        return res.status(400).json({
          message: 'Missing required field: userContext',
        });
      }

      const result = await schemeMatcher.evaluateScheme(
        req.params.id,
        userContext as UserContext
      );

      if (!result) {
        return res.status(404).json({ message: 'Scheme not found' });
      }

      res.json({ eligibilityResult: result });
    } catch (error) {
      console.error('Evaluate scheme error:', error);
      res.status(500).json({ message: 'Internal server error' });
    }
  });

  return router;
}
