import { KnowledgeDocument, SourceCard, LanguageCode, VaaniIntent } from '../../types';
import { IKnowledgeStore } from './interfaces';
import { Retriever } from './Retriever';
import { DocumentLoader } from './DocumentLoader';

export class KnowledgeService {
  private store: IKnowledgeStore;
  private retriever: Retriever;
  private documentLoader: DocumentLoader;

  constructor(store: IKnowledgeStore) {
    this.store = store;
    this.retriever = new Retriever(store);
    this.documentLoader = new DocumentLoader(store);
  }

  /**
   * Determine if intent requires knowledge retrieval
   */
  requiresKnowledge(intent: VaaniIntent): boolean {
    const knowledgeIntents: VaaniIntent[] = [
      'scholarship_discovery',
      'government_service',
      'education',
      'agriculture',
      'healthcare',
      'document_help',
      'application_help',
    ];
    return knowledgeIntents.includes(intent);
  }

  /**
   * Get knowledge context for LLM
   */
  async getContextForIntent(
    query: string,
    intent: VaaniIntent,
    language?: LanguageCode
  ): Promise<{ context: string; sources: SourceCard[]; isGrounded: boolean }> {
    if (!this.requiresKnowledge(intent)) {
      return { context: '', sources: [], isGrounded: false };
    }

    try {
      const { context, sources } = await this.retriever.getContextForLLM(query, language);

      if (!context) {
        // No relevant knowledge found
        return {
          context: '',
          sources: [],
          isGrounded: false,
        };
      }

      return {
        context: this.formatContextForLLM(context, intent, language),
        sources,
        isGrounded: true,
      };
    } catch (error) {
      console.error('Knowledge retrieval error:', error);
      return { context: '', sources: [], isGrounded: false };
    }
  }

  /**
   * Format retrieved context for LLM consumption
   */
  private formatContextForLLM(context: string, intent: VaaniIntent, language?: LanguageCode): string {
    const intentLabels: Record<VaaniIntent, string> = {
      scholarship_discovery: 'scholarships and education schemes',
      government_service: 'government services and welfare schemes',
      education: 'educational information',
      agriculture: 'agricultural information',
      healthcare: 'healthcare information',
      document_help: 'document requirements and procedures',
      application_help: 'application processes',
      general_question: 'general information',
      greeting: '',
      unknown: '',
    };

    const contextLabel = intentLabels[intent] || 'relevant information';

    let formatted = `## Retrieved Knowledge (${contextLabel})\n\n`;
    formatted += context;
    
    if (language) {
      const langNote = this.getLanguageNote(language);
      if (langNote) {
        formatted += `\n\n${langNote}`;
      }
    }

    return formatted;
  }

  private getLanguageNote(language: LanguageCode): string {
    const notes: Partial<Record<LanguageCode, string>> = {
      en: 'Information is in English.',
      hi: 'Respond in Hindi as the user is communicating in Hindi.',
      gu: 'Respond in Gujarati as the user is communicating in Gujarati.',
      mr: 'Respond in Marathi as the user is communicating in Marathi.',
      mixed: 'Respond in the language the user is using.',
    };
    return notes[language] || notes.en || '';
  }

  /**
   * Get document loader for admin ingestion
   */
  getDocumentLoader(): DocumentLoader {
    return this.documentLoader;
  }

  /**
   * Get store for direct access
   */
  getStore(): IKnowledgeStore {
    return this.store;
  }

  /**
   * Get store statistics
   */
  async getStats(): Promise<{ documentCount: number; chunkCount: number }> {
    return {
      documentCount: await this.store.getDocumentCount(),
      chunkCount: await this.store.getChunkCount(),
    };
  }
}
