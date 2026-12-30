# Archimedea Advisor

Recommends a loadout for Warframe's Elite Deep Archimedea (EDA) and Elite Temporal Archimedea (ETA): enter your weekly selection, missions and restrictions, and it names the best combination and the requirement to skip.

Open `index.html` in a browser. No installation needed.

The scores come from player runs in a [forum thread](https://forums.warframe.com/topic/1517346-your-edaeta-experience-this-week/) and from hand-set rules. They are a rough guide, damage is not calculated.

## Update the data

With a local LLM (Ollama, 16 GB graphics card):

    ollama pull gemma4:12b
    python update.py --pages 10-12

If the forum blocks the download, copy the page text into `thread.txt` and run `python update.py thread.txt`. Another model: `--model gpt-oss:20b`.

With Claude or Antigravity: open the repo and ask for "update the runs". The steps are in `AGENTS.md`.

New Warframes and weapons after a patch:

    python update.py --items

Fan project, not affiliated with Digital Extremes. Item data: [WFCD](https://github.com/WFCD/warframe-items).
