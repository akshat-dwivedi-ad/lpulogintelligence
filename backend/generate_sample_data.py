from pathlib import Path

import pandas as pd


OUTPUT = Path(__file__).resolve().parents[1] / "sample_data"
OUTPUT.mkdir(parents=True, exist_ok=True)

samples = {
    "synthetic_network_logs.xlsx": {
        "Network": pd.DataFrame(
            {
                "Date": ["2026-11-19 08:15:00", "2026-11-19 08:16:00"],
                "Message": ["Synthetic sample: firewall policy updated", "Synthetic sample: connection timeout"],
                "Level": ["INFO", "WARNING"],
                "Server": ["SYNTH_NET_01", "SYNTH_NET_01"],
            }
        )
    },
    "synthetic_erp_logs.xlsx": {
        "ERP Events": pd.DataFrame(
            {
                "Description": ["Synthetic sample: database connection timeout", "Synthetic sample: login succeeded"],
                "Event_Time": ["2026-11-20 10:30:00", "2026-11-20 10:31:00"],
                "Host": ["SYNTH_ERP_01", "SYNTH_ERP_01"],
                "Username": ["sample_user", "sample_user"],
                "Severity": ["critical", "info"],
            }
        )
    },
    "synthetic_auth_logs.xlsx": {
        "Authentication": pd.DataFrame(
            {
                "Activity": ["2026-11-21 09:00:00", "2026-11-21 09:05:00"],
                "Log_Message": ["Synthetic sample: failed authentication", "Synthetic sample: password reset"],
                "Priority": ["ERROR", "INFO"],
                "Account": ["sample_student", "sample_staff"],
            }
        )
    },
}

for filename, sheets in samples.items():
    with pd.ExcelWriter(OUTPUT / filename, engine="openpyxl") as writer:
        for sheet_name, frame in sheets.items():
            frame.to_excel(writer, sheet_name=sheet_name, index=False)
