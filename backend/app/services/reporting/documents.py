import json
from datetime import datetime
from html import escape
from io import BytesIO

from openpyxl import Workbook
from openpyxl.styles import Alignment, Font, PatternFill
from openpyxl.utils import get_column_letter
from reportlab.lib import colors
from reportlab.lib.enums import TA_CENTER
from reportlab.lib.pagesizes import letter
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import inch
from reportlab.platypus import (
    Paragraph,
    SimpleDocTemplate,
    Spacer,
    Table,
    TableStyle,
)


def build_pdf_report(report_data: dict) -> bytes:
    output = BytesIO()
    document = SimpleDocTemplate(
        output,
        pagesize=letter,
        rightMargin=0.65 * inch,
        leftMargin=0.65 * inch,
        topMargin=0.6 * inch,
        bottomMargin=0.6 * inch,
        title="LPU Log Intelligence Analysis Report",
    )
    styles = getSampleStyleSheet()
    styles.add(
        ParagraphStyle(
            name="ReportTitle",
            parent=styles["Title"],
            alignment=TA_CENTER,
            textColor=colors.HexColor("#1d4ed8"),
            fontSize=20,
            leading=25,
        )
    )
    styles.add(
        ParagraphStyle(
            name="SmallBody",
            parent=styles["BodyText"],
            fontSize=8,
            leading=10,
            wordWrap="CJK",
        )
    )
    story = [
        Paragraph("LPU Log Intelligence", styles["ReportTitle"]),
        Paragraph("Analysis report · generated " + datetime.now().strftime("%Y-%m-%d %H:%M"), styles["Normal"]),
        Spacer(1, 14),
    ]

    def heading(title):
        story.extend([Paragraph(escape(title), styles["Heading2"]), Spacer(1, 5)])

    def table(rows, widths=None):
        rendered = [
            [
                Paragraph(escape(str(value if value is not None else "—")), styles["SmallBody"])
                for value in row
            ]
            for row in rows
        ]
        result = Table(rendered, colWidths=widths, repeatRows=1, hAlign="LEFT")
        result.setStyle(
            TableStyle(
                [
                    ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#eaf1fb")),
                    ("TEXTCOLOR", (0, 0), (-1, 0), colors.HexColor("#1e3a8a")),
                    ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
                    ("GRID", (0, 0), (-1, -1), 0.35, colors.HexColor("#d8e0eb")),
                    ("VALIGN", (0, 0), (-1, -1), "TOP"),
                    ("LEFTPADDING", (0, 0), (-1, -1), 6),
                    ("RIGHTPADDING", (0, 0), (-1, -1), 6),
                    ("TOPPADDING", (0, 0), (-1, -1), 5),
                    ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
                ]
            )
        )
        story.extend([result, Spacer(1, 10)])

    dataset = report_data["dataset"]
    run = report_data["run"]
    quality = report_data["quality"]
    metrics = run["result_metrics"]
    priorities = report_data["priority_counts"]
    heading("Dataset and source")
    table(
        [
            ["Field", "Value"],
            ["Dataset", dataset["dataset_name"]],
            ["Dataset ID", dataset["id"]],
            ["Original filename", dataset["original_filename"]],
            ["Analysis run", run["id"]],
            ["Records processed", report_data["record_count"]],
        ],
        [1.7 * inch, 5.3 * inch],
    )
    heading("Data quality")
    table(
        [["Measure", "Count"], ["Total source rows", quality.get("total_rows")],
         ["Valid rows", quality.get("valid_rows")], ["Empty rows", quality.get("empty_rows")],
         ["Duplicate rows", quality.get("duplicate_rows")], ["Missing messages", quality.get("missing_messages")],
         ["Invalid timestamps", quality.get("invalid_timestamps")]],
        [4.5 * inch, 2.5 * inch],
    )
    heading("Analysis configuration")
    table(
        [
            ["Setting", "Value"],
            ["Clustering algorithm", run["algorithm_configuration"].get("algorithm")],
            ["Configuration", json.dumps(run["algorithm_configuration"], default=str)[:3000]],
            ["Features", ", ".join(run["feature_configuration"].get("anomaly_features", []))
             or "TF-IDF text features; anomaly detection " + run["anomaly_status"]],
        ],
        [1.7 * inch, 5.3 * inch],
    )
    heading("Clustering results and evaluation")
    table(
        [
            ["Metric", "Value / availability"],
            ["Number of clusters", metrics.get("number_of_clusters")],
            ["Records analyzed", metrics.get("records_analyzed")],
            ["Noise records", metrics.get("noise_count")],
            ["Silhouette score", metrics.get("silhouette_score")],
            ["Silhouette status", metrics.get("silhouette_status")],
            ["Davies-Bouldin index", metrics.get("davies_bouldin_index")],
            ["Davies-Bouldin status", metrics.get("davies_bouldin_status")],
        ],
        [2.4 * inch, 4.6 * inch],
    )
    if run["anomaly_status"] == "completed":
        anomaly_metrics = metrics.get("anomaly_detection", {})
        anomaly_rows = [
            ["Anomaly measure", "Value"],
            ["Scored records", anomaly_metrics.get("records_analyzed")],
            ["Flagged records", anomaly_metrics.get("anomalies_detected")],
            ["Score orientation", anomaly_metrics.get("score_orientation")],
        ]
    else:
        anomaly_rows = [["Anomaly detection", "Not run for this analysis"]]
    heading("Anomalies and priority distribution")
    anomaly_rows.extend(
        [["LOW priority", priorities.get("LOW", 0)],
         ["MEDIUM priority", priorities.get("MEDIUM", 0)],
         ["HIGH priority", priorities.get("HIGH", 0)]]
    )
    table(anomaly_rows, [3.2 * inch, 3.8 * inch])
    heading("Important findings and investigation steps")
    if report_data["insights"]:
        for insight in report_data["insights"]:
            story.extend(
                [
                    Paragraph(
                        f"<b>{escape(insight.title)}</b> · {escape(insight.category)} · {escape(insight.priority)}",
                        styles["BodyText"],
                    ),
                    Paragraph(escape(insight.description), styles["SmallBody"]),
                    Paragraph(
                        "<b>Possible explanation:</b> " + escape(insight.possible_explanation),
                        styles["SmallBody"],
                    ),
                    Paragraph(
                        "<b>Suggested investigation:</b> " + escape(insight.suggested_action),
                        styles["SmallBody"],
                    ),
                    Paragraph(
                        "<b>Evidence:</b> " + escape(json.dumps(insight.evidence, default=str)[:1200]),
                        styles["SmallBody"],
                    ),
                    Spacer(1, 8),
                ]
            )
    else:
        story.append(Paragraph("No insights are available for this run.", styles["BodyText"]))
    heading("Methodology and limitations")
    story.append(
        Paragraph(
            escape(
                "Clustering uses TF-IDF text vectors with the configured K-Means or DBSCAN method. "
                "Isolation Forest anomaly scores are unsupervised indicators, not proof of an attack, "
                "failure, or incident. Priority is a separate rule-based estimate. Categories and "
                "possible explanations are heuristic and do not establish a verified root cause. "
                "Silhouette and Davies-Bouldin metrics are shown only when valid; unavailable metrics "
                "include the backend's reason."
            ),
            styles["SmallBody"],
        )
    )
    document.build(story)
    return output.getvalue()


def build_excel_report(report_data: dict) -> bytes:
    workbook = Workbook()
    summary = workbook.active
    summary.title = "Executive Summary"
    dataset = report_data["dataset"]
    run = report_data["run"]
    summary_rows = [
        ["LPU Log Intelligence · Analysis Summary", ""],
        ["Analysis run ID", run["id"]],
        ["Dataset ID", dataset["id"]],
        ["Dataset name", dataset["dataset_name"]],
        ["Source filename", dataset["original_filename"]],
        ["Generated at", datetime.now().isoformat(timespec="minutes")],
        ["Records analyzed", report_data["record_count"]],
        ["Clustering algorithm", run["algorithm_configuration"].get("algorithm")],
        ["Number of clusters", run["result_metrics"].get("number_of_clusters")],
        ["Silhouette score", run["result_metrics"].get("silhouette_score")],
        ["Silhouette status", run["result_metrics"].get("silhouette_status")],
        ["Davies-Bouldin index", run["result_metrics"].get("davies_bouldin_index")],
        ["Davies-Bouldin status", run["result_metrics"].get("davies_bouldin_status")],
        ["Anomaly status", run["anomaly_status"]],
        ["Anomalies detected", run["result_metrics"].get("anomaly_detection", {}).get("anomalies_detected", 0)],
    ]
    summary_rows.extend(
        [[f"{level} priority", report_data["priority_counts"].get(level, 0)] for level in ("LOW", "MEDIUM", "HIGH")]
    )
    summary_rows.extend(
        [["Quality: total rows", report_data["quality"].get("total_rows")],
         ["Quality: valid rows", report_data["quality"].get("valid_rows")],
         ["Quality: empty rows", report_data["quality"].get("empty_rows")],
         ["Quality: duplicates", report_data["quality"].get("duplicate_rows")],
         ["Quality: missing messages", report_data["quality"].get("missing_messages")],
         ["Quality: invalid timestamps", report_data["quality"].get("invalid_timestamps")]]
    )
    for row in summary_rows:
        summary.append(row)

    logs = workbook.create_sheet("All Processed Logs")
    log_headers = [
        "Analysis Run ID", "Log Record ID", "Timestamp", "Message", "Severity", "Source", "User",
        "Cluster ID", "Anomaly Score", "Anomaly", "Priority", "Original Filename", "Sheet", "Original Row",
        "Original Data",
    ]
    logs.append(log_headers)
    for record, analysis_result in report_data["records"]:
        logs.append(
            [
                run["id"], record.id, record.timestamp, record.message, record.severity, record.source,
                record.user, analysis_result.cluster_label, analysis_result.anomaly_score,
                analysis_result.is_anomaly, analysis_result.priority, record.source_file, record.sheet_name,
                record.original_row, json.dumps(record.original_data, ensure_ascii=False, default=str),
            ]
        )

    clusters = workbook.create_sheet("Clusters")
    clusters.append(["Analysis Run ID", "Cluster ID", "Records", "Percentage", "Keywords", "Category", "Representative Messages"])
    for cluster in report_data["clusters"]:
        clusters.append(
            [
                run["id"], cluster.cluster_label, cluster.record_count, cluster.percentage,
                ", ".join(cluster.keywords), cluster.likely_category,
                " | ".join(item.get("message", "") for item in cluster.representative_records),
            ]
        )

    anomalies = workbook.create_sheet("Anomalies")
    anomalies.append(
        ["Analysis Run ID", "Dataset ID", "Log Record ID", "Anomaly Score", "Flagged", "Reason", "Priority",
         "Message", "Timestamp", "Severity", "Source", "Filename", "Sheet", "Original Row"]
    )
    for record, analysis_result in report_data["records"]:
        if analysis_result.is_anomaly:
            anomalies.append(
                [
                    run["id"], dataset["id"], record.id, analysis_result.anomaly_score, True,
                    analysis_result.detection_reason, analysis_result.priority, record.message,
                    record.timestamp, record.severity, record.source, record.source_file,
                    record.sheet_name, record.original_row,
                ]
            )

    insights = workbook.create_sheet("Insights")
    insights.append(
        ["Analysis Run ID", "Title", "Category", "Priority", "Description", "Possible Explanation",
         "Evidence", "Suggested Action", "Heuristic Confidence"]
    )
    for insight in report_data["insights"]:
        insights.append(
            [
                run["id"], insight.title, insight.category, insight.priority, insight.description,
                insight.possible_explanation, json.dumps(insight.evidence, ensure_ascii=False, default=str),
                insight.suggested_action, insight.confidence,
            ]
        )

    priority = workbook.create_sheet("Priority Summary")
    priority.append(["Analysis Run ID", "Priority", "Record Count"])
    for level in ("LOW", "MEDIUM", "HIGH"):
        priority.append([run["id"], level, report_data["priority_counts"].get(level, 0)])

    for sheet in workbook.worksheets:
        sheet.freeze_panes = "A2" if sheet.title != "Executive Summary" else "A2"
        sheet.auto_filter.ref = sheet.dimensions
        for cell in sheet[1]:
            cell.font = Font(bold=True, color="FFFFFF")
            cell.fill = PatternFill("solid", fgColor="1D4ED8")
            cell.alignment = Alignment(vertical="center", wrap_text=True)
        for column_cells in sheet.columns:
            width = max(
                (min(len(str(cell.value or "")), 48) for cell in column_cells),
                default=12,
            )
            sheet.column_dimensions[get_column_letter(column_cells[0].column)].width = max(width + 2, 12)
        sheet.row_dimensions[1].height = 30
    output = BytesIO()
    workbook.save(output)
    return output.getvalue()
