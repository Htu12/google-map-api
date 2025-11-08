const fs = require("fs/promises");
const { getJson } = require("serpapi");

class Handle {
    #C = {
        pathCsv: "./nhansu_vii_ttlt.csv",
        pathApiKey: "./config.json",
        outCsv: "./Result/nhansu_vii_ttlt_geocoded.csv",
        throttleMs: 2000
    };

    async #readFile(filePath) {
        return fs.readFile(filePath, { encoding: "utf8" });
    }

    async #writeFile(filePath, data) {
        return fs.writeFile(filePath, data, { encoding: "utf8" });
    }

    async #sleep(ms) {
        return new Promise((r) => setTimeout(r, ms));
    }

    async #getApiKey() {
        const raw = await this.#readFile(this.#C.pathApiKey);
        const config = JSON.parse(raw);
        if (!config.API_KEY) throw new Error("Thiếu API_KEY trong config.json");
        return config.API_KEY;
    }

    async #getCsvLines() {
        const raw = await this.#readFile(this.#C.pathCsv);
        // Chuẩn hoá xuống dòng \n, cắt khoảng trắng thừa
        const lines = raw.replace(/\r\n/g, "\n").replace(/\r/g, "\n").trimEnd().split("\n");
        if (lines.length < 2) throw new Error("CSV không có dữ liệu.");
        return lines;
    }

    async #getDataLines() {
        const lines = await this.#getCsvLines();
        // bỏ header, giữ tất cả dòng dữ liệu
        return lines.slice(1);
    }

    async #getHeader() {
        const lines = await this.#getCsvLines();
        return lines[0];
    }

    /**
     * NOTE: Bạn đang lấy địa chỉ cột index 3 (cột thứ 4). Điều chỉnh nếu CSV khác cấu trúc.
     */
    async #getAddressList() {
        const dataLines = await this.#getDataLines();
        return dataLines.map((line) => {
            const cells = line.split(","); // CHỈ an toàn khi không có dấu phẩy trong giá trị
            return (cells[3] || "").trim();
        });
    }

    #normalizeAddress(address) {
        if (!address.includes("Bắc Ninh")) {
            return `${address}, Bắc Ninh`;
        }
        return address;
    }

    /**
     * Bọc SerpAPI thành Promise để await
     */
    async #getGeoCode(address) {
        const apiKey = await this.#getApiKey();
        const params = {
            engine: "google_maps",
            q: address,
            api_key: apiKey
        };
        return new Promise((resolve, reject) => {
            getJson(params, (data, err) => {
                if (err) return reject(err);
                resolve(data);
            });
        });
    }

    #extractGeo(geoData) {
        try {
            const lat = geoData?.place_results?.gps_coordinates?.latitude;
            const lng = geoData?.place_results?.gps_coordinates?.longitude;
            if (typeof lat === "number" && typeof lng === "number") {
                return { latitude: lat, longitude: lng };
            }
            // fallback: thử kết quả đầu của “local_results”
            const first = geoData?.local_results?.[0]?.gps_coordinates;
            if (first?.latitude && first?.longitude) {
                return { latitude: first.latitude, longitude: first.longitude };
            }
            return { latitude: "", longitude: "" };
        } catch {
            return { latitude: "", longitude: "" };
        }
    }

    #createNewLine(oldLine, geo) {
        return `${oldLine},${geo.latitude},${geo.longitude}`;
    }

    #createNewHeader(oldHeader) {
        return `${oldHeader},latitude,longitude`;
    }

    async run() {
        const [header, dataLines, addresses] = await Promise.all([
            this.#getHeader(),
            this.#getDataLines(),
            this.#getAddressList()
        ]);

        const newHeader = this.#createNewHeader(header);
        const outLines = [newHeader];

        // Nếu bạn muốn giới hạn test, chỉnh limit ở đây
        // const limit = 2; // demo
        // const iterCount = Math.min(limit, dataLines.length);

        const iterCount = dataLines.length;

        for (let i = 0; i < iterCount; i++) {
            const address = addresses[i];
            const oldLine = dataLines[i];

            let geo = { latitude: "", longitude: "" };
            if (address) {
                try {
                    const normalizedAddress = this.#normalizeAddress(address);
                    const geoData = await this.#getGeoCode(normalizedAddress);
                    this.#writeFile(`./Debugs/debug_geo_${i + 1}.json`, JSON.stringify(geoData, null, 2));
                    geo = this.#extractGeo(geoData);
                } catch (e) {
                    // Logging mềm, không văng tiến trình
                    console.error(`Geo lỗi tại dòng ${i + 2} (${address}):`, e?.message || e);
                }
            }

            const newLine = this.#createNewLine(oldLine, geo);
            outLines.push(newLine);

            // Tôn trọng rate limit
            await this.#sleep(this.#C.throttleMs);
        }

        // Ghi file kết quả
        const output = outLines.join("\n") + "\n";
        await this.#writeFile(this.#C.outCsv, output);
        console.log(`Hoàn tất. Đã ghi ${this.#C.outCsv}`);
    }
}

new Handle().run().catch((e) => {
    console.error("Lỗi tổng:", e);
    process.exit(1);
});

//    api map for: serpapi.com
//    git remote add origin https://github.com/Htu12/google-map-api.git
