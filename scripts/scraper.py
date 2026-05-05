#!/usr/bin/env python3
"""
One Piece WT100 Selenium scraper.
Step 1: Open the site in a visible browser window.
Step 2: Wait 10 seconds, then click the .trigger button.
"""

import re
import time
from selenium import webdriver
from selenium.webdriver.chrome.options import Options
from selenium.webdriver.common.by import By

URL = "https://onepiecewt100-2026.com/en/vote/"


def create_driver() -> webdriver.Chrome:
    options = Options()
    # Headless is intentionally OFF so you can see the browser
    options.add_argument("--window-size=1400,900")
    return webdriver.Chrome(options=options)


if __name__ == "__main__":
    print(f"Opening {URL} ...")
    driver = create_driver()
    driver.get(URL)

    print("Waiting 5 seconds...")
    time.sleep(5)

    print("Clicking .trigger button...")
    trigger = driver.find_element(By.CSS_SELECTOR, ".trigger")
    trigger.click()
    print("Clicked.")

    faction_select_element = driver.find_element(By.CSS_SELECTOR, "select[name='faction']")
    print(f"Found faction select: {faction_select_element}")

    def find_and_click_submit():
        actions_div = driver.find_element(By.CSS_SELECTOR, "div.actions")
        submit_button = actions_div.find_element(By.CSS_SELECTOR, ":first-child")
        submit_button.click()
        time.sleep(2)

    characters = {}  # keyed by face_id (int)

    def parse_results(faction_name: str, org_name: str):
        # Each result card is a <li data-intersect> inside .results ul.
        # The name comes from the alt attribute of <img data-portrait-image>.
        # The face ID comes from the same img's src, e.g. /assets/faces/0001.png
        result_items = driver.find_elements(By.CSS_SELECTOR, ".results li[data-intersect]")
        print(f"Found {len(result_items)} result cards")

        for li in result_items:
            img = li.find_element(By.CSS_SELECTOR, "img[data-portrait-image]")
            name = img.get_attribute("alt")
            src = img.get_attribute("src")
            face_id = int(re.search(r"/assets/faces/(\d+)\.png", src).group(1))
            local_image = f"./data/images/characters/character_{face_id:04d}.png"
            occ_list = []
            org_list = []
            
            if face_id in characters:
              # Character already exists - verify we can safely update
              existing = characters[face_id]

              if len(existing["occupation"]) > 0:
                occ_list = existing["occupation"]
              if faction_name not in occ_list:
                occ_list.append(faction_name)
              
              if len(existing["organization"]) > 0:
                org_list = existing["organization"]
              if org_name not in org_list:
                org_list.append(org_name)
            
            characters[face_id] = {
              "name": name,
              "image": local_image,
              "appearance_rank": face_id,
              "occupation": occ_list,
              "organization": org_list,
            }

            print('  ', characters[face_id])

    
    form_ele = driver.find_element(By.CSS_SELECTOR, "form.form")
    search_button = form_ele.find_element(By.CSS_SELECTOR, "button.submit")
    search_button.click()
    time.sleep(5)
    parse_results(faction_name="", org_name="")
    
    from selenium.webdriver.support.ui import Select
    import sys
    import json
    from pathlib import Path

    faction_options = Select(faction_select_element).options
    for faction_option in faction_options:
        faction_value = faction_option.get_attribute("value")
        faction_name = faction_option.text.strip()
        if not faction_value:
            continue

        Select(faction_select_element).select_by_value(faction_value)
        time.sleep(0.5)

        # Each faction has its own organization select identified by data-group=faction_value
        organization_select_element = None
        if faction_value == '':
            organization_select_element = driver.find_element(By.CSS_SELECTOR, "select[name='organization']")
        else:
          organization_select_element = driver.find_element(
              By.CSS_SELECTOR, f"select[name='organization'][data-group='{faction_value}']"
          )
        organization_options = Select(organization_select_element).options
        for org_option in organization_options:
            org_value = org_option.get_attribute("value")
            org_name = org_option.text.strip()

            print(f"\nFaction={faction_name!r}, Org={org_name!r}")
            Select(faction_select_element).select_by_value(faction_value)
            Select(organization_select_element).select_by_value(org_value)
            time.sleep(0.3)

            find_and_click_submit()

            parse_results(faction_name, org_name)
            print('#'*20)

    print(f"Built dictionary with {len(characters)} characters")
    
    sorted_characters = [characters[key] for key in sorted(characters.keys())]

    output_path = Path("../data/characters.json")
    output_path.parent.mkdir(parents=True, exist_ok=True)

    with output_path.open("w", encoding="utf-8") as f:
      json.dump(sorted_characters, f, ensure_ascii=False, indent=2)

    print(f"Exported {len(sorted_characters)} characters to {output_path}")

    print("Press Enter to close.")
    input()
    driver.quit()
    print("Done.")
