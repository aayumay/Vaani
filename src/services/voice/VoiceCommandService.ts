/**
 * VoiceCommandService — Phase 8: Voice Navigation Foundation
 * 
 * Implements safe, typed voice commands for navigation.
 * Does NOT attempt unrestricted voice-controlled navigation.
 * 
 * Supported commands:
 * - OPEN_DOCUMENTS: "Open documents" / "Documents dikhao"
 * - OPEN_DISCOVER: "Show scholarships" / "Scholarship dikhao"
 * - OPEN_ACTIONS: "Show actions" / "Actions dikhao"
 * - OPEN_MY_VAANI: "Open profile" / "Profile dikhao"
 * - GO_BACK: "Go back" / "Back"
 * - REPEAT_RESPONSE: "Repeat" / "Again bol"
 * - STOP_SPEAKING: "Stop" / "Rok"
 * - HELP: "Help" / "Madad"
 */

import type { LanguageCode } from '../../types';
import { languageService } from '../language/LanguageService';

// ─── Types ─────────────────────────────────────────────────────────────────

export type VoiceCommandType =
  | 'OPEN_DOCUMENTS'
  | 'OPEN_DISCOVER'
  | 'OPEN_ACTIONS'
  | 'OPEN_MY_VAANI'
  | 'OPEN_APPLICATIONS'
  | 'GO_BACK'
  | 'REPEAT_RESPONSE'
  | 'STOP_SPEAKING'
  | 'HELP'
  | 'SWITCH_LANGUAGE'
  // Phase 11: Application-specific commands
  | 'CONTINUE_APPLICATION'
  | 'REVIEW_APPLICATION'
  | 'UPLOAD_DOCUMENT'
  | 'CHECK_ELIGIBILITY'
  | 'SHOW_MISSING_INFORMATION'
  | 'UNKNOWN';

export interface VoiceCommand {
  type: VoiceCommandType;
  confidence: number;
  originalText: string;
  language: LanguageCode;
  parameters?: Record<string, string>;
}

export interface NavigationAction {
  screen?: string;
  action: 'navigate' | 'goBack' | 'repeat' | 'stop' | 'help' | 'switchLanguage' | 'showMissing';
  command: VoiceCommandType;
}

// ─── Command patterns ─────────────────────────────────────────────────────────

interface CommandPattern {
  type: VoiceCommandType;
  patterns: RegExp[];
  priority: number; // Higher = checked first
}

const COMMAND_PATTERNS: CommandPattern[] = [
  // STOP_SPEAKING - Highest priority (immediate action)
  {
    type: 'STOP_SPEAKING',
    patterns: [
      /^(stop|rok|ruk|thamo|hatti)$/i,
      /^(stop speaking|rok do|ruk jao|band karo)$/i,
    ],
    priority: 100,
  },
  
  // REPEAT_RESPONSE
  {
    type: 'REPEAT_RESPONSE',
    patterns: [
      /^(repeat|phire|phir|again|fir|aakhi|bol| bolo)$/i,
      /^(say again|once more|repeat it|phire bol|punha bol)$/i,
    ],
    priority: 90,
  },
  
  // GO_BACK
  {
    type: 'GO_BACK',
    patterns: [
      /^(back|pichha|pichhe|pichhla| atrás|voltar)$/i,
      /^(go back|phire|jaiye|wapis)$/i,
      /^(previous screen|old screen)$/i,
    ],
    priority: 80,
  },
  
  // OPEN_DOCUMENTS - Phase 10: Extended multilingual patterns
  {
    type: 'OPEN_DOCUMENTS',
    patterns: [
      /^(documents?|doc|dok|dokyo)$/i,
      /^(documents dikhao|documents dikhaye|documents dikhao|open documents|show documents)$/i,
      /^(mera documents|my documents|documents dekhana|mara documents|mari documents)$/i,
      /^(documents batavo|documents batau|documents dikhau)$/i,
      /^(humra documents|hamara documents|apna documents)$/i,
    ],
    priority: 70,
  },
  
  // OPEN_APPLICATIONS - Phase 11: Extended multilingual patterns
  {
    type: 'OPEN_APPLICATIONS',
    patterns: [
      /^(applications?|application|app)$/i,
      /^(applications dikhao|show applications|my applications|mera applications)$/i,
      /^(application form|forms|apply|apply karna)$/i,
      /^(mara applications|mari applications|humra applications)$/i,
      /^(application open karo|applications kholo|app kholo)$/i,
    ],
    priority: 70,
  },
  
  // Phase 11: Application-specific commands
  // CONTINUE_APPLICATION
  {
    type: 'CONTINUE_APPLICATION',
    patterns: [
      /^(continue|continue application|continue my application)$/i,
      /^(application continue karo|aage badho|continue karo)$/i,
      /^(application chalu karo|mari application chalu karo)$/i,
      /^(scholarship application continue karo|application aage le jao)$/i,
    ],
    priority: 75,
  },
  
  // REVIEW_APPLICATION
  {
    type: 'REVIEW_APPLICATION',
    patterns: [
      /^(review|review application|check application)$/i,
      /^(application dekho|application check karo)$/i,
      /^(my application|dekhana|application dikhao)$/i,
    ],
    priority: 70,
  },
  
  // UPLOAD_DOCUMENT (for application)
  {
    type: 'UPLOAD_DOCUMENT',
    patterns: [
      /^(upload document|document upload|upload karna)$/i,
      /^(document dalo|document lagavo)$/i,
      /^(documents add karo|paper upload karo)$/i,
    ],
    priority: 65,
  },
  
  // CHECK_ELIGIBILITY
  {
    type: 'CHECK_ELIGIBILITY',
    patterns: [
      /^(check eligibility|eligibility dekho|paltrika check)$/i,
      /^(eligibility kya hai|am I eligible|paltrika)$/i,
      /^(paltrika jano|eligibility verify karo)$/i,
    ],
    priority: 60,
  },
  
  // SHOW_MISSING_INFORMATION
  {
    type: 'SHOW_MISSING_INFORMATION',
    patterns: [
      /^(show missing|missing information|kya kami hai)$/i,
      /^(kya chahiye|kyu kami hai|information kami)$/i,
      /^(missing batavo|kam che|dekho ki kya kami bacha)$/i,
    ],
    priority: 55,
  },
  
  // OPEN_ACTIONS
  {
    type: 'OPEN_ACTIONS',
    patterns: [
      /^(actions?|karmo|kaam)$/i,
      /^(actions dikhao|show actions|what to do|kyu karna hai|kem karvu)$/i,
      /^(next steps|what's next|aage kaam)$/i,
    ],
    priority: 65,
  },
  
  // OPEN_DISCOVER - Phase 10: Extended multilingual patterns
  {
    type: 'OPEN_DISCOVER',
    patterns: [
      /^(scholarships?|scholarship|scholarship dikhao|scholarships dikhao)$/i,
      /^(schemes?|scheme dikhao|government schemes|schemes dikhao)$/i,
      /^(discover|explore|show scholarships|find scholarships)$/i,
      /^(koi scholarship|scholarship che|scholarship hai|scholarship maate)$/i,
      /^(scholarship|sahiayak|schemes dikhao|scholarship dikhau)$/i,
      /^(humke scholarship|bhok scholarship|scholarship mil sakela)$/i,
    ],
    priority: 60,
  },
  
  // OPEN_MY_VAANI
  {
    type: 'OPEN_MY_VAANI',
    patterns: [
      /^(profile|my vaani|my profile| mera profile)$/i,
      /^(settings?|preferences?|preference)$/i,
      /^(profile dikhao|my profile dikhao| mera profile dikhao)$/i,
    ],
    priority: 55,
  },
  
  // HELP
  {
    type: 'HELP',
    patterns: [
      /^(help|help me|help|madad|sahayta)$/i,
      /^(how to use|how does this work|kyasa kaam kare|kem kaam kare)$/i,
      /^(what can you do|you can|tera kaam su che)$/i,
    ],
    priority: 50,
  },
  
  // SWITCH_LANGUAGE - Only if explicitly language switching
  {
    type: 'SWITCH_LANGUAGE',
    patterns: [
      /^(speak in hindi|hindi mein bol|hindi|speak gujarati|gujarati mein bol)$/i,
      /^(english mein bol|switch to|badal do|bhasha badlo)$/i,
    ],
    priority: 40,
  },
];

// ─── Service ─────────────────────────────────────────────────────────────────

export class VoiceCommandService {
  /**
   * Attempt to parse voice input as a navigation command.
   * Returns null if the input is not a recognized command.
   */
  recognize(text: string, language?: LanguageCode): VoiceCommand | null {
    if (!text || !text.trim()) {
      return null;
    }

    const normalized = text.trim().toLowerCase();
    
    // Check each command pattern in priority order
    const sortedPatterns = [...COMMAND_PATTERNS].sort((a, b) => b.priority - a.priority);
    
    for (const { type, patterns } of sortedPatterns) {
      for (const pattern of patterns) {
        if (pattern.test(normalized)) {
          // Extract parameters if needed
          const parameters = this.extractParameters(type, normalized);
          
          return {
            type,
            confidence: 0.9,
            originalText: text,
            language: language || 'en',
            parameters,
          };
        }
      }
    }

    // Not a recognized command
    return null;
  }

  /**
   * Extract parameters from command text
   */
  private extractParameters(type: VoiceCommandType, text: string): Record<string, string> {
    const params: Record<string, string> = {};
    
    switch (type) {
      case 'SWITCH_LANGUAGE':
        if (text.includes('hindi')) {
          params.targetLanguage = 'hi';
        } else if (text.includes('gujarati')) {
          params.targetLanguage = 'gu';
        } else if (text.includes('english')) {
          params.targetLanguage = 'en';
        }
        break;
        
      case 'OPEN_DOCUMENTS':
      case 'OPEN_DISCOVER':
      case 'OPEN_ACTIONS':
      case 'OPEN_APPLICATIONS':
      case 'OPEN_MY_VAANI':
        // Extract any qualifiers like "my", "all", etc.
        if (text.includes('my') || text.includes('mera') || text.includes('mari')) {
          params.scope = 'my';
        }
        break;
    }
    
    return params;
  }

  /**
   * Get the navigation action for a command
   */
  getNavigationAction(command: VoiceCommand): NavigationAction | null {
    switch (command.type) {
      case 'OPEN_DOCUMENTS':
        return {
          screen: 'documents',
          action: 'navigate',
          command: 'OPEN_DOCUMENTS',
        };
        
      case 'OPEN_DISCOVER':
        return {
          screen: 'discover',
          action: 'navigate',
          command: 'OPEN_DISCOVER',
        };
        
      case 'OPEN_ACTIONS':
        return {
          screen: 'actions',
          action: 'navigate',
          command: 'OPEN_ACTIONS',
        };
        
      case 'OPEN_APPLICATIONS':
        return {
          screen: 'applications',
          action: 'navigate',
          command: 'OPEN_APPLICATIONS',
        };
        
      case 'OPEN_MY_VAANI':
        return {
          screen: 'profile',
          action: 'navigate',
          command: 'OPEN_MY_VAANI',
        };
        
      case 'GO_BACK':
        return {
          action: 'goBack',
          command: 'GO_BACK',
        };
        
      case 'REPEAT_RESPONSE':
        return {
          action: 'repeat',
          command: 'REPEAT_RESPONSE',
        };
        
      case 'STOP_SPEAKING':
        return {
          action: 'stop',
          command: 'STOP_SPEAKING',
        };
        
      case 'HELP':
        return {
          action: 'help',
          command: 'HELP',
        };
        
      case 'SWITCH_LANGUAGE':
        return {
          action: 'switchLanguage',
          command: 'SWITCH_LANGUAGE',
        };
      
      // Phase 11: Application-specific actions
      case 'CONTINUE_APPLICATION':
        return {
          screen: 'applications',
          action: 'navigate',
          command: 'CONTINUE_APPLICATION',
        };
        
      case 'REVIEW_APPLICATION':
        return {
          screen: 'applications',
          action: 'navigate',
          command: 'REVIEW_APPLICATION',
        };
        
      case 'UPLOAD_DOCUMENT':
        return {
          screen: 'documents',
          action: 'navigate',
          command: 'UPLOAD_DOCUMENT',
        };
        
      case 'CHECK_ELIGIBILITY':
        return {
          screen: 'eligibility',
          action: 'navigate',
          command: 'CHECK_ELIGIBILITY',
        };
        
      case 'SHOW_MISSING_INFORMATION':
        return {
          action: 'showMissing',
          command: 'SHOW_MISSING_INFORMATION',
        };
        
      default:
        return null;
    }
  }

  /**
   * Get a voice command suggestion text
   */
  getSuggestionForScreen(screen: string): string[] {
    switch (screen) {
      case 'documents':
        return [
          'Open documents',
          'Documents dikhao',
          'Mera documents',
        ];
      case 'discover':
        return [
          'Show scholarships',
          'Scholarship dikhao',
          'Schemes dikhao',
        ];
      case 'actions':
        return [
          'What to do next',
          'Actions dikhao',
          'Kya karna hai',
        ];
      case 'applications':
        return [
          'Show applications',
          'Applications dikhao',
          'Apply karvu che',
        ];
      case 'profile':
        return [
          'Open profile',
          'Settings',
          'Preferences',
        ];
      default:
        return [];
    }
  }
}

// ─── Singleton ───────────────────────────────────────────────────────────────

export const voiceCommandService = new VoiceCommandService();

export default voiceCommandService;
