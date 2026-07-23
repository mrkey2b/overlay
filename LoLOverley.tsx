"use client";

import { useEffect, useMemo, useState } from "react";

type SpellKey = "Q" | "W" | "E" | "R";

type CooldownState = {
    remaining?: number;
    duration?: number;
    startedAt?: number;
};

type LolData = {
    activePlayer?: {
        riotId?: string;
        level?: number;
        currentGold?: number;
        abilities?: Record<
            SpellKey,
            {
                abilityLevel?: number;
                displayName?: string;
                id?: string;
                cooldown?: number;
            }
        >;
        championStats?: {
            currentHealth?: number;
            maxHealth?: number;
            resourceValue?: number;
            resourceMax?: number;
            resourceType?: string;
            attackDamage?: number;
            abilityPower?: number;
            armor?: number;
            magicResist?: number;
            attackSpeed?: number;
            moveSpeed?: number;
            abilityHaste?: number;
            critChance?: number;
        };
    };

    allPlayers?: Array<{
        riotId?: string;
        championName?: string;
        rawChampionName?: string;
        isDead?: boolean;
        respawnTimer?: number;
        scores?: {
            kills?: number;
            deaths?: number;
            assists?: number;
            creepScore?: number;
            wardScore?: number;
        };
        items?: Array<{
            itemID?: number;
            slot?: number;
            count?: number;
            displayName?: string;
        }>;
        summonerSpells?: {
            summonerSpellOne?: {
                displayName?: string;
                rawDisplayName?: string;
                cooldown?: number;
            };
            summonerSpellTwo?: {
                displayName?: string;
                rawDisplayName?: string;
                cooldown?: number;
            };
        };
    }>;

    gameData?: {
        gameTime?: number;
        gameMode?: string;
    };

    cooldowns?: {
        abilities?: Partial<Record<SpellKey, CooldownState>>;
        summoners?: {
            D?: CooldownState;
            F?: CooldownState;
        };
    };

    receivedAt?: number;
};

type DDragonSpell = {
    id: string;
    name: string;
    image: {
        full: string;
    };
};

type DDragonChampion = {
    id: string;
    name: string;
    image: {
        full: string;
    };
    passive?: {
        name: string;
        image: {
            full: string;
        };
    };
    spells?: DDragonSpell[];
};

type DDragonData = {
    version: string;
    champion?: DDragonChampion;
};

const SPELL_KEYS = ["Q", "W", "E", "R"] as const;

function clampPercent(value = 0, max = 1) {
    if (max <= 0) return 0;
    return Math.max(0, Math.min(100, (value / max) * 100));
}

function formatTime(seconds = 0) {
    const safeSeconds = Math.max(0, seconds);
    const minutes = Math.floor(safeSeconds / 60);
    const remainingSeconds = Math.floor(safeSeconds % 60);

    return `${minutes}:${remainingSeconds.toString().padStart(2, "0")}`;
}

function formatNumber(value?: number, decimals = 0) {
    if (typeof value !== "number" || Number.isNaN(value)) {
        return "0";
    }

    return value.toFixed(decimals);
}

function getChampionId(rawChampionName?: string, championName?: string) {
    const rawId = rawChampionName?.replace(
        "game_character_displayname_",
        "",
    );

    if (rawId) return rawId;

    // Quelques différences entre le nom affiché et l'identifiant DDragon
    const aliases: Record<string, string> = {
        Wukong: "MonkeyKing",
        "Cho'Gath": "Chogath",
        "LeBlanc": "Leblanc",
        "Kai'Sa": "Kaisa",
        "Kha'Zix": "Khazix",
        "Vel'Koz": "Velkoz",
        "Rek'Sai": "RekSai",
        "Nunu & Willump": "Nunu",
        "Dr. Mundo": "DrMundo",
    };

    return championName ? aliases[championName] ?? championName : null;
}

function extractSummonerId(rawDisplayName?: string) {
    if (!rawDisplayName) return null;

    const match = rawDisplayName.match(
        /SummonerSpell_(.+?)_DisplayName/,
    );

    return match?.[1] ?? null;
}

function assetUrl(
    version: string,
    type: "champion" | "spell" | "item" | "passive",
    file: string,
) {
    return `https://ddragon.leagueoflegends.com/cdn/${version}/img/${type}/${file}`;
}

function HudFrame({
    children,
    className = "",
}: {
    children: React.ReactNode;
    className?: string;
}) {
    return (
        <div
            className={[
                "border border-[#785a28]",
                "bg-[linear-gradient(180deg,rgba(7,18,27,.98),rgba(1,10,15,.98))]",
                "shadow-[0_8px_24px_rgba(0,0,0,.65),inset_0_0_0_1px_rgba(200,155,60,.12)]",
                className,
            ].join(" ")}
        >
            {children}
        </div>
    );
}

function StatRow({
    label,
    value,
}: {
    label: string;
    value: string | number;
}) {
    return (
        <div className="flex h-[21px] items-center justify-between gap-5 text-[13px] font-semibold">
            <span className="text-[#9aa4ad]">{label}</span>
            <span className="text-[#f0e6d2]">{value}</span>
        </div>
    );
}

function ResourceBar({
    value,
    max,
    type,
}: {
    value: number;
    max: number;
    type: "health" | "mana" | "energy" | "other";
}) {
    const width = clampPercent(value, max);

    const background =
        type === "health"
            ? "from-[#0c7025] via-[#11a636] to-[#19d64b]"
            : type === "energy"
                ? "from-[#8b7416] via-[#d1ad19] to-[#f3d532]"
                : type === "mana"
                    ? "from-[#0758a5] via-[#087fd0] to-[#13c4f3]"
                    : "from-[#6e268f] via-[#9e36c7] to-[#c45bf0]";

    return (
        <div className="relative h-[23px] overflow-hidden border border-black/90 bg-[#02090e]">
            <div
                className={`h-full bg-gradient-to-r ${background} transition-[width] duration-200 ease-linear`}
                style={{ width: `${width}%` }}
            />

            <div className="absolute inset-0 flex items-center justify-center text-[14px] font-black tracking-wide text-white drop-shadow-[0_1px_2px_black]">
                {Math.max(0, Math.floor(value))} / {Math.max(0, Math.floor(max))}
            </div>
        </div>
    );
}

function SpellSlot({
    label,
    icon,
    level,
    maxLevel = 5,
    cooldown,
    disabled,
}: {
    label: string;
    icon?: string;
    level?: number;
    maxLevel?: number;
    cooldown?: number;
    disabled?: boolean;
}) {
    const remaining = Math.max(0, cooldown ?? 0);
    const onCooldown = remaining > 0;

    return (
        <div className="flex flex-col items-center">
            <div
                className={[
                    "relative h-[54px] w-[54px] overflow-hidden",
                    "border border-[#785a28] bg-[#07121b]",
                    "shadow-[inset_0_0_12px_rgba(0,0,0,.9)]",
                    disabled ? "opacity-40" : "",
                ].join(" ")}
            >
                {icon ? (
                    <img
                        src={icon}
                        alt={label}
                        draggable={false}
                        className={[
                            "absolute inset-0 h-full w-full object-cover",
                            onCooldown ? "brightness-[.28] grayscale-[.2]" : "",
                        ].join(" ")}
                    />
                ) : (
                    <div className="absolute inset-0 bg-gradient-to-br from-[#17364c] to-[#02080d]" />
                )}

                {onCooldown && (
                    <>
                        <div className="absolute inset-0 bg-black/35" />

                        <div className="absolute inset-0 flex items-center justify-center text-[19px] font-black text-white drop-shadow-[0_2px_2px_black]">
                            {remaining < 10
                                ? remaining.toFixed(1)
                                : Math.ceil(remaining)}
                        </div>
                    </>
                )}

                <div className="absolute bottom-0 left-0 flex h-[17px] min-w-[18px] items-center justify-center bg-black/85 px-1 text-[11px] font-black text-[#f0e6d2]">
                    {label}
                </div>
            </div>

            {typeof level === "number" && (
                <div className="mt-[3px] flex gap-[2px]">
                    {Array.from({ length: maxLevel }).map((_, index) => (
                        <span
                            key={index}
                            className={[
                                "h-[4px] w-[7px]",
                                index < level
                                    ? "bg-[#c89b3c]"
                                    : "bg-[#1b252c]",
                            ].join(" ")}
                        />
                    ))}
                </div>
            )}
        </div>
    );
}

function ItemSlot({
    version,
    item,
}: {
    version: string;
    item?: {
        itemID?: number;
        count?: number;
        displayName?: string;
    };
}) {
    return (
        <div className="relative h-[50px] w-[50px] overflow-hidden border border-[#785a28] bg-[#07121b] shadow-[inset_0_0_10px_rgba(0,0,0,.8)]">
            {item?.itemID ? (
                <img
                    src={assetUrl(
                        version,
                        "item",
                        `${item.itemID}.png`,
                    )}
                    alt={item.displayName ?? `Item ${item.itemID}`}
                    draggable={false}
                    className="h-full w-full object-cover"
                />
            ) : (
                <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,#102331,#040b10)]" />
            )}

            {(item?.count ?? 0) > 1 && (
                <span className="absolute bottom-0 right-1 text-[12px] font-black text-white drop-shadow-[0_1px_2px_black]">
                    {item?.count}
                </span>
            )}
        </div>
    );
}

type OverlayMode = "compact" | "expanded";

type LolOverlayProps = {
    mode?: OverlayMode;
};

export default function LolOverlay({
    mode = "expanded",
}: LolOverlayProps) {
    const [data, setData] = useState<LolData | null>(null);
    const [version, setVersion] = useState("");
    const [champion, setChampion] =
        useState<DDragonChampion | null>(null);
    const [now, setNow] = useState(Date.now());

    useEffect(() => {
        let mounted = true;

        async function loadVersion() {
            try {
                const response = await fetch(
                    "/api/games/lol/ddragon",
                    {
                        cache: "no-store",
                    },
                );

                if (!response.ok) {
                    throw new Error(
                        `DDragon API error ${response.status}`,
                    );
                }

                const json = await response.json();

                if (mounted && json.version) {
                    setVersion(json.version);
                }
            } catch (error) {
                console.error("Impossible de charger DDragon :", error);
            }
        }

        void loadVersion();

        return () => {
            mounted = false;
        };
    }, []);

    useEffect(() => {
        let mounted = true;

        async function loadLiveData() {
            try {
                const response = await fetch("/api/lol/live", {
                    cache: "no-store",
                });

                if (!response.ok) return;

                const json = await response.json();

                if (
                    mounted &&
                    json.status !== "waiting" &&
                    json.activePlayer
                ) {
                    setData(json);
                }
            } catch {
                // Évite de polluer la console entre deux parties
            }
        }

        void loadLiveData();

        const interval = window.setInterval(loadLiveData, 250);

        return () => {
            mounted = false;
            window.clearInterval(interval);
        };
    }, []);

    const player = useMemo(() => {
        if (!data?.activePlayer?.riotId || !data.allPlayers) {
            return null;
        }

        return (
            data.allPlayers.find(
                (candidate) =>
                    candidate.riotId === data.activePlayer?.riotId,
            ) ?? null
        );
    }, [data]);

    const championId = useMemo(
        () =>
            getChampionId(
                player?.rawChampionName,
                player?.championName,
            ),
        [player?.rawChampionName, player?.championName],
    );

    useEffect(() => {
        if (!championId) {
            setChampion(null);
            return;
        }

        const safeChampionId = championId;
        let mounted = true;

        async function loadChampion() {
            try {
                const response = await fetch(
                    `/api/games/lol/ddragon/champion/${encodeURIComponent(
                        safeChampionId,
                    )}`,
                    {
                        cache: "no-store",
                    },
                );

                if (!response.ok) {
                    throw new Error(
                        `Champion DDragon error ${response.status}`,
                    );
                }

                const json: DDragonData = await response.json();

                if (mounted) {
                    setChampion(json.champion ?? null);

                    if (json.version) {
                        setVersion(json.version);
                    }
                }
            } catch (error) {
                console.error(
                    "Impossible de charger le champion :",
                    error,
                );

                if (mounted) {
                    setChampion(null);
                }
            }
        }

        void loadChampion();

        return () => {
            mounted = false;
        };
    }, [championId]);

    useEffect(() => {
        const interval = window.setInterval(() => {
            setNow(Date.now());
        }, 100);

        return () => window.clearInterval(interval);
    }, []);

    function resolveCooldown(
        cooldown?: CooldownState,
        directValue?: number,
    ) {
        if (
            cooldown?.startedAt &&
            typeof cooldown.duration === "number"
        ) {
            const elapsed = (now - cooldown.startedAt) / 1000;
            return Math.max(0, cooldown.duration - elapsed);
        }

        if (typeof cooldown?.remaining === "number") {
            const age = data?.receivedAt
                ? (now - data.receivedAt) / 1000
                : 0;

            return Math.max(0, cooldown.remaining - age);
        }

        return Math.max(0, directValue ?? 0);
    }

    if (!data?.activePlayer?.championStats) {
        return (
            <HudFrame className="fixed bottom-5 left-5 px-5 py-3 text-sm font-semibold text-[#c8aa6e]">
                En attente d&apos;une partie LoL...
            </HudFrame>
        );
    }

    const active = data.activePlayer;
    const stats = active.championStats;
    if (!stats) return null;
    const scores = player?.scores;

    const currentHealth = stats.currentHealth ?? 0;
    const maxHealth = stats.maxHealth ?? 0;
    const currentResource = stats.resourceValue ?? 0;
    const maxResource = stats.resourceMax ?? 0;

    const resourceType = stats.resourceType?.toUpperCase();
    const resourceBarType =
        resourceType === "MANA"
            ? "mana"
            : resourceType === "ENERGY"
                ? "energy"
                : "other";

    const championPortrait =
        version && champion?.image?.full
            ? assetUrl(
                version,
                "champion",
                champion.image.full,
            )
            : version && championId
                ? assetUrl(
                    version,
                    "champion",
                    `${championId}.png`,
                )
                : null;

    const spells = champion?.spells ?? [];

    const summonerOne =
        player?.summonerSpells?.summonerSpellOne;
    const summonerTwo =
        player?.summonerSpells?.summonerSpellTwo;

    const summonerOneId = extractSummonerId(
        summonerOne?.rawDisplayName,
    );
    const summonerTwoId = extractSummonerId(
        summonerTwo?.rawDisplayName,
    );

    const summonerOneIcon =
        version && summonerOneId
            ? assetUrl(
                version,
                "spell",
                `${summonerOneId}.png`,
            )
            : undefined;

    const summonerTwoIcon =
        version && summonerTwoId
            ? assetUrl(
                version,
                "spell",
                `${summonerTwoId}.png`,
            )
            : undefined;

    const normalItems = Array.from({ length: 6 }).map(
        (_, slot) =>
            player?.items?.find((item) => item.slot === slot),
    );

    return (
        <div className="pointer-events-none fixed inset-0 z-50 select-none font-sans text-white">
            {mode === "expanded" && (
                <HudFrame className="bottom-[10%] absolute left-1/2 flex -translate-x-1/2 items-center px-7 py-2">
                    <span className="text-[13px] font-semibold tracking-wide text-[#c8aa6e]">
                        {data.gameData?.gameMode ?? "LOL"}
                    </span>

                    <span className="mx-7 text-[24px] font-black text-[#39b5f3]">
                        {formatTime(data.gameData?.gameTime)}
                    </span>

                    <span className="text-[13px] font-semibold text-[#f0d58a]">
                        {Math.floor(active.currentGold ?? 0)} PO
                    </span>
                </HudFrame>
            )}

            {/* HUD DU BAS */}
            <div
                className={[
                    "absolute bottom-3 left-1/2 origin-bottom -translate-x-1/2",
                    "transition-all duration-200",
                    mode === "compact"
                        ? "scale-[0.72] lg:scale-[0.78] xl:scale-[0.86]"
                        : "scale-[0.82] lg:scale-[0.88] xl:scale-100",
                ].join(" ")}
            >
                <div className="flex items-end">
                    {/* STATS + KDA */}

                    {mode === "expanded" && (
                        <HudFrame className="w-[200px] px-4 py-3">
                            <div className="mb-2 flex items-center justify-between border-b border-[#785a28]/50 pb-2">
                                <div>
                                    <div className="text-[10px] uppercase tracking-widest text-[#7f8c94]">
                                        KDA
                                    </div>

                                    <div className="text-[17px] font-black text-[#f0d58a]">
                                        {scores?.kills ?? 0} /{" "}
                                        {scores?.deaths ?? 0} /{" "}
                                        {scores?.assists ?? 0}
                                    </div>
                                </div>

                                <div className="text-right">
                                    <div className="text-[10px] uppercase tracking-widest text-[#7f8c94]">
                                        CS
                                    </div>

                                    <div className="text-[17px] font-black text-[#f0e6d2]">
                                        {scores?.creepScore ?? 0}
                                    </div>
                                </div>
                            </div>

                            <StatRow
                                label="AD"
                                value={formatNumber(stats.attackDamage)}
                            />
                            <StatRow
                                label="AP"
                                value={formatNumber(stats.abilityPower)}
                            />
                            <StatRow
                                label="ARM"
                                value={formatNumber(stats.armor)}
                            />
                            <StatRow
                                label="MR"
                                value={formatNumber(stats.magicResist)}
                            />
                            <StatRow
                                label="AS"
                                value={formatNumber(stats.attackSpeed, 2)}
                            />
                            <StatRow
                                label="MS"
                                value={formatNumber(stats.moveSpeed)}
                            />
                            <StatRow
                                label="AH"
                                value={formatNumber(stats.abilityHaste)}
                            />
                        </HudFrame>
                    )}

                    {/* PORTRAIT */}
                    <div className="relative z-10 -mx-[7px] mb-[2px] h-[132px] w-[132px]">
                        <div className="absolute inset-0 overflow-hidden rounded-full border-[4px] border-[#c89b3c] bg-[#07121b] shadow-[0_5px_18px_rgba(0,0,0,.8)]">
                            {championPortrait ? (
                                <img
                                    src={championPortrait}
                                    alt={
                                        player?.championName ??
                                        "Champion"
                                    }
                                    draggable={false}
                                    className={[
                                        "h-full w-full scale-[1.08] object-cover",
                                        player?.isDead
                                            ? "grayscale brightness-[.35]"
                                            : "",
                                    ].join(" ")}
                                />
                            ) : (
                                <div className="flex h-full w-full items-center justify-center text-sm font-black text-[#c8aa6e]">
                                    {player?.championName ?? "CHAMP"}
                                </div>
                            )}

                            {player?.isDead && (
                                <div className="absolute inset-0 flex items-center justify-center bg-[#330000]/35 text-[24px] font-black text-[#ff6868]">
                                    {Math.ceil(
                                        player.respawnTimer ?? 0,
                                    )}
                                </div>
                            )}
                        </div>

                        {/* Le niveau est maintenant en dehors du overflow-hidden */}
                        <div className="absolute -bottom-1 right-0 flex h-[39px] w-[39px] items-center justify-center rounded-full border-2 border-[#c89b3c] bg-[#03080c] text-[18px] font-black text-white shadow-lg">
                            {active.level ?? 0}
                        </div>
                    </div>

                    {/* SORTS ET BARRES */}
                    <HudFrame className="w-[560px] px-3 pb-3 pt-2">
                        <div className="mb-[7px] flex items-start justify-center gap-[7px]">
                            {SPELL_KEYS.map((key, index) => {
                                const liveSpell =
                                    active.abilities?.[key];
                                const ddragonSpell = spells[index];

                                const cooldown =
                                    resolveCooldown(
                                        data.cooldowns?.abilities?.[
                                        key
                                        ],
                                        liveSpell?.cooldown,
                                    );

                                const maxLevel =
                                    key === "R" ? 3 : 5;

                                return (
                                    <SpellSlot
                                        key={key}
                                        label={key}
                                        icon={
                                            version &&
                                                ddragonSpell?.image?.full
                                                ? assetUrl(
                                                    version,
                                                    "spell",
                                                    ddragonSpell
                                                        .image.full,
                                                )
                                                : undefined
                                        }
                                        level={
                                            liveSpell?.abilityLevel ??
                                            0
                                        }
                                        maxLevel={maxLevel}
                                        cooldown={cooldown}
                                        disabled={
                                            (liveSpell?.abilityLevel ??
                                                0) === 0
                                        }
                                    />
                                );
                            })}

                            <div className="mx-[3px] h-[54px] w-px bg-[#785a28]/70" />

                            <SpellSlot
                                label="D"
                                icon={summonerOneIcon}
                                cooldown={resolveCooldown(
                                    data.cooldowns?.summoners?.D,
                                    summonerOne?.cooldown,
                                )}
                            />

                            <SpellSlot
                                label="F"
                                icon={summonerTwoIcon}
                                cooldown={resolveCooldown(
                                    data.cooldowns?.summoners?.F,
                                    summonerTwo?.cooldown,
                                )}
                            />
                        </div>

                        <ResourceBar
                            type="health"
                            value={currentHealth}
                            max={maxHealth}
                        />

                        <div className="mt-[2px]">
                            <ResourceBar
                                type={resourceBarType}
                                value={currentResource}
                                max={maxResource}
                            />
                        </div>
                    </HudFrame>
                    <HudFrame className="w-[262px] p-3">
                        {/* ITEMS */}

                        <div className="grid grid-cols-4 gap-[7px]">
                            {normalItems.map((item, index) => (
                                <ItemSlot
                                    key={index}
                                    version={version}
                                    item={item}
                                />
                            ))}
                        </div>

                        <div className="mt-[9px] flex h-[42px] items-center justify-between border border-[#785a28] bg-[#071923] px-4">
                            <div className="flex h-[20px] w-[20px] items-center justify-center rounded-full bg-[#c99527] text-[12px] font-black text-[#4a3208]">
                                G
                            </div>

                            <span className="text-[22px] font-black text-[#f0d58a]">
                                {Math.floor(
                                    active.currentGold ?? 0,
                                )}
                            </span>
                        </div>
                    </HudFrame>

                    {mode === "expanded" && (
                        <></>
                    )}
                </div>
            </div>
        </div>
    );
}
