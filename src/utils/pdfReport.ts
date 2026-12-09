import { jsPDF } from 'jspdf';
import type { AiReportRecord, AnalyticsSummary } from '../shared/types';

export function exportAiReportToPdf(report: AiReportRecord, analytics: AnalyticsSummary | null): void {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 44;
  const maxWidth = pageWidth - margin * 2;
  let y = 52;

  const ensureSpace = (needed: number) => {
    if (y + needed > 780) {
      doc.addPage();
      y = 52;
    }
  };

  // Header
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.setTextColor(53, 37, 205);
  doc.text('ScholarFlow AI — Student Feedback Intelligence Report', margin, y);
  y += 22;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(100, 116, 139);
  doc.text(
    `Report Scope: ${report.reportType.toUpperCase()}  |  Department: ${report.departmentFilter}  |  Records: ${report.feedbackCount}  |  Generated: ${new Date(report.createdAt).toLocaleString()}`,
    margin,
    y,
  );
  y += 18;
  doc.setDrawColor(203, 213, 225);
  doc.line(margin, y, pageWidth - margin, y);
  y += 20;

  // KPIs if available
  if (analytics) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.setTextColor(15, 23, 42);
    doc.text('Key Campus Metrics', margin, y);
    y += 16;

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    doc.setTextColor(51, 65, 85);
    const kpiLine = `Total: ${analytics.kpis.total}   |   Positive: ${analytics.kpis.positive}   |   Negative: ${analytics.kpis.negative}   |   Neutral: ${analytics.kpis.neutral}   |   Pending: ${analytics.kpis.pending}   |   Resolved: ${analytics.kpis.resolved} (${analytics.kpis.resolutionRate}%)`;
    doc.text(kpiLine, margin, y);
    y += 24;
  }

  // Executive Summary
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(15, 23, 42);
  doc.text('Executive Summary', margin, y);
  y += 16;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(51, 65, 85);
  const summaryLines = doc.splitTextToSize(report.executiveSummary, maxWidth);
  doc.text(summaryLines, margin, y);
  y += summaryLines.length * 14 + 16;

  // Improvement Trends
  ensureSpace(60);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(15, 23, 42);
  doc.text('Improvement & Satisfaction Trends', margin, y);
  y += 16;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(51, 65, 85);
  const trendLines = doc.splitTextToSize(report.improvementTrends, maxWidth);
  doc.text(trendLines, margin, y);
  y += trendLines.length * 14 + 16;

  // Top Repeated Issues
  if (report.topIssues.length > 0) {
    ensureSpace(80);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.setTextColor(15, 23, 42);
    doc.text('Clustered Recurring Issues', margin, y);
    y += 16;

    for (const issue of report.topIssues) {
      ensureSpace(55);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10);
      doc.setTextColor(30, 41, 59);
      doc.text(
        `• ${issue.title} (${issue.department} / ${issue.category} — ${issue.reportCount} reports, ${issue.priority})`,
        margin,
        y,
      );
      y += 14;
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(71, 85, 105);
      const recLines = doc.splitTextToSize(`Action: ${issue.recommendation}`, maxWidth - 14);
      doc.text(recLines, margin + 12, y);
      y += recLines.length * 13 + 8;
    }
  }

  // Department Summaries
  if (report.departmentSummaries.length > 0) {
    ensureSpace(80);
    y += 6;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.setTextColor(15, 23, 42);
    doc.text('Department-Wise Summaries', margin, y);
    y += 16;

    for (const dept of report.departmentSummaries) {
      ensureSpace(55);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10);
      doc.setTextColor(53, 37, 205);
      doc.text(`${dept.department} (${dept.feedbackCount} reports)`, margin, y);
      y += 14;
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(51, 65, 85);
      const deptLines = doc.splitTextToSize(dept.summary, maxWidth);
      doc.text(deptLines, margin, y);
      y += deptLines.length * 13 + 10;
    }
  }

  // Actionable Recommendations
  if (report.recommendations.length > 0) {
    ensureSpace(80);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.setTextColor(15, 23, 42);
    doc.text('Prioritized Administrative Recommendations', margin, y);
    y += 16;

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    doc.setTextColor(51, 65, 85);
    for (let i = 0; i < report.recommendations.length; i++) {
      ensureSpace(34);
      const lines = doc.splitTextToSize(`${i + 1}. ${report.recommendations[i]}`, maxWidth);
      doc.text(lines, margin, y);
      y += lines.length * 14 + 6;
    }
  }

  doc.save(`scholarflow-${report.reportType}-report-${new Date().toISOString().slice(0, 10)}.pdf`);
}
