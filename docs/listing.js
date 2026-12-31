const statusLabel = document.querySelector("#status");
const availability = document.querySelector("#availability");
const urlField = document.querySelector("#url");
const feedback = document.querySelector("#feedback");

async function showRepository() {
  const source = new URL("index.json", location.href);
  try {
    const response = await fetch(source, { cache: "no-cache" });
    if (!response.ok) throw new Error("Listing unavailable");
    const { packages } = await response.json();
    const versions = packages["com.usaturn.avatar-tools"]?.versions;
    if (!versions || !Object.keys(versions).length) return;

    urlField.value = source.href;
    document.querySelector("#add").href = "vcc://vpm/addRepo?url=" + encodeURIComponent(source.href);
    statusLabel.textContent = "VPM 配布中";
    availability.textContent = "";
    document.querySelector("#repository").hidden = false;
  } catch {
    statusLabel.textContent = "配布状況を確認できません";
    availability.textContent = "一覧を取得できませんでした。時間をおいて再読み込みしてください。";
  }
}

document.querySelector("#copy").addEventListener("click", async () => {
  try {
    await navigator.clipboard.writeText(urlField.value);
    feedback.textContent = "URL をコピーしました。";
  } catch {
    urlField.focus();
    urlField.select();
    feedback.textContent = "選択した URL を手動でコピーしてください。";
  }
});

if (location.protocol !== "file:") showRepository();
