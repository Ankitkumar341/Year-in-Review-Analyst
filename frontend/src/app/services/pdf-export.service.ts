import { Injectable } from '@angular/core';
import { StoryResponse, YearPlan } from '../models/review.models';

@Injectable({ providedIn: 'root' })
export class PdfExportService {

  async exportStoryPdf(story: StoryResponse, plan: YearPlan): Promise<void> {
    // Lazy-load jsPDF only when exporting so the initial app bundle stays ultra-fast
    const { jsPDF } = await import('jspdf');
    const doc = new jsPDF({ unit: 'pt', format: 'a4' });
    const margin = 48;
    const maxWidth = doc.internal.pageSize.getWidth() - margin * 2;
    let y = margin;

    const addText = (text: string, size: number, bold = false, color: [number, number, number] = [38, 33, 29]) => {
      doc.setFont('helvetica', bold ? 'bold' : 'normal');
      doc.setFontSize(size);
      doc.setTextColor(color[0], color[1], color[2]);
      const lines = doc.splitTextToSize(text, maxWidth);
      for (const line of lines) {
        if (y > doc.internal.pageSize.getHeight() - margin) {
          doc.addPage();
          y = margin;
        }
        doc.text(line, margin, y);
        y += size * 1.45;
      }
    };

    // Header band
    doc.setFillColor(184, 92, 56);
    doc.rect(0, 0, doc.internal.pageSize.getWidth(), 8, 'F');

    addText('YEARLENS  •  SHAREABLE YEAR IN REVIEW', 9, true, [184, 92, 56]);
    y += 4;
    addText(story.title, 20, true, [38, 33, 29]);
    y += 4;
    addText(`Privacy Audit: ${story.privacyAuditMessage}`, 9, false, [56, 102, 82]);
    y += 14;

    const plainStory = story.storyMarkdown
      .replace(/^#+\s*/gm, '')
      .replace(/\*\*/g, '');
    addText(plainStory, 10.5, false, [55, 48, 42]);

    y += 14;
    addText('Year-Ahead Action Roadmap', 14, true, [38, 33, 29]);
    y += 4;
    addText(plan.headline, 10, false, [92, 82, 73]);
    y += 8;

    for (const action of plan.quarterlyRoadmap) {
      addText(`${action.horizon} [${action.actionType}] — ${action.title}`, 10.5, true, [184, 92, 56]);
      addText(`${action.description} (Success metric: ${action.successMetric})`, 9.5, false, [55, 48, 42]);
      y += 6;
    }

    const fileName = story.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 48) + '.pdf';
    doc.save(fileName);
  }
}
