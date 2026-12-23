import { ApiClient } from './apiClient';

/**
 * AI Assistant & Load Analysis Facade.
 * Routes all LLM requests through the FastAPI backend (/api/v1/ai/chat/*) so no
 * API keys are ever exposed in the browser bundle, with deterministic local
 * fallbacks when the Python backend is offline.
 */
export type AiSource = 'backend' | 'openrouter' | 'local';

export interface AiResult {
  text: string;
  source: AiSource;
  model?: string;
  error?: string;
}

export const OpenRouterService = {
  async generateResponse(
    userPrompt: string,
    chatHistory: { role: 'user' | 'assistant'; content: string }[] = [],
    customerContext?: Record<string, any>
  ): Promise<AiResult> {
    try {
      const res = await ApiClient.sendChatMessage(userPrompt, chatHistory, customerContext);
      if (res?.response) {
        return {
          text: res.response,
          source: 'backend',
          model: 'fastapi-copilot',
        };
      }
      return { text: '', source: 'local', error: 'Empty backend response' };
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Backend unavailable';
      return { text: '', source: 'local', error: msg };
    }
  },

  async generateStabilityReport(metrics: {
    lateralOffsetCm: number;
    truckWidthCm: number;
    cogHeightCm: number;
    truckHeightCm: number;
    volumeUtilization: number;
    weightUtilization: number;
    placedItems: number;
    unplacedItems: number;
    mode?: 'truck' | 'air' | 'sea';
  }): Promise<AiResult> {
    try {
      const res = await ApiClient.analyzeLoad('stability', metrics);
      if (res?.text) {
        return {
          text: res.text,
          source: res.source === 'openrouter' ? 'backend' : 'local',
          model: res.model,
        };
      }
    } catch {
      // Fall back to local deterministic engineering assessment when backend is offline
    }

    const vehicleLabel =
      metrics.mode === 'air' ? 'aircraft cargo hold' :
      metrics.mode === 'sea' ? 'vessel hold' : 'truck';
    const lateralPct = Math.round((metrics.lateralOffsetCm / Math.max(1, metrics.truckWidthCm / 2)) * 100);
    const cogHeightPct = Math.round((metrics.cogHeightCm / Math.max(1, metrics.truckHeightCm)) * 100);
    const safetyRating =
      lateralPct < 20 && cogHeightPct < 55 ? 'EXCELLENT' :
      lateralPct < 40 ? 'GOOD' : 'NEEDS ATTENTION';

    let text: string;
    if (safetyRating === 'EXCELLENT') {
      text = `This load is balanced and safe. Weight is spread evenly and kept low — the ${vehicleLabel} should handle smoothly. ${metrics.unplacedItems > 0 ? `${metrics.unplacedItems} item(s) could not fit.` : 'All items are loaded.'}`;
    } else if (safetyRating === 'GOOD') {
      text = `Generally safe with a small lean (${metrics.lateralOffsetCm.toFixed(1)} cm off-center). Use moderate caution. ${metrics.unplacedItems > 0 ? `${metrics.unplacedItems} item(s) did not fit.` : ''}`;
    } else {
      text = `Noticeable imbalance (${metrics.lateralOffsetCm.toFixed(1)} cm off-center). Redistribute heavy items before departure.`;
    }
    return { text, source: 'local' };
  },

  async generateLoadInsight(metrics: {
    mode: 'truck' | 'air' | 'sea';
    vehicleName: string;
    vehicleLengthCm: number;
    vehicleWidthCm: number;
    vehicleHeightCm: number;
    maxWeightKg: number;
    volumeUtilization: number;
    weightUtilization: number;
    placedItems: number;
    unplacedItems: number;
    unplacedNames?: string[];
    suggestedLengthCm?: number;
    suggestedWidthCm?: number;
    suggestedHeightCm?: number;
  }): Promise<AiResult> {
    try {
      const res = await ApiClient.analyzeLoad('insight', metrics);
      if (res?.text) {
        return {
          text: res.text,
          source: res.source === 'openrouter' ? 'backend' : 'local',
          model: res.model,
        };
      }
    } catch {
      // Fall back to local deterministic stacking heuristic
    }

    const modeLabel = metrics.mode === 'air' ? 'aircraft' : metrics.mode === 'sea' ? 'vessel' : 'truck';
    const stackedWell = metrics.volumeUtilization > 40 && metrics.weightUtilization < 95;
    let text = stackedWell
      ? `Items are stacked efficiently (${metrics.volumeUtilization.toFixed(0)}% space). Weight distribution looks workable.`
      : `Utilization is ${metrics.volumeUtilization.toFixed(0)}% — review stacking and heavy-item placement.`;

    if (metrics.unplacedItems > 0) {
      text += ` ${metrics.unplacedItems} item(s) could not fit in ${metrics.vehicleName}. Consider a larger ${modeLabel} or split shipments.`;
    } else {
      text += ` All cargo fits in the current ${modeLabel}.`;
    }
    return { text, source: 'local' };
  },
};
