# Music Streaming Licensing & Artist Royalty Models — Deep Dive

Nov 20, 2026 · @Boris

## TL;DR

Launching a real on-demand streaming service means licensing two separate copyrights in every territory, paying out roughly 70% of revenue, and fronting advances and minimum guarantees before the first user arrives. For True Library, building on top of the services people already pay for is the realistic path; owning playback is not.

- **Two copyrights per track.** The recording (master), licensed directly from labels, and the composition (song), licensed via publishers, collecting societies and, in the US, a compulsory mechanical licence administered by the MLC.
- **About 70% goes out.** On Spotify roughly two-thirds of every music dollar goes to rights holders; majors get about 52% of revenue for masters and publishing gets about 15% on top.
- **Entry ticket is cash up front.** Labels ask new services for advances, minimum revenue guarantees and sometimes equity; reported deals range from $2M (2010) to $8M (CÜR Media, 2014) for the three majors alone.
- **Pro-rata is still the default.** Each service pools revenue and splits it by share of all streams. The 2023–2025 reforms (Spotify's 1,000-stream floor, Deezer's artist-centric model) tweak who qualifies and how streams are weighted, not the pool size.
- **User-centric exists but moves little money.** SoundCloud (since 2021) and Tidal pay from each listener's own subscription; a French government study found the shift is modest for most artists.
- **Paid-only services pay more per stream.** Qobuz disclosed $0.0187 per stream (audited); Apple says about $0.01; Spotify averages $0.003–0.005, largely because of its free tier and high usage.
- **Direct-to-fan sidesteps the pool.** Bandcamp passes about 82% of each sale to the artist or label.
- **Spotify's own API is now gated.** Since May 2025 public apps need 250,000 MAU and a registered business for extended access; dev mode is capped at 5 users since Feb 2026. This is the biggest practical constraint on True Library.

## The rights stack

Every track carries two copyrights, and a streaming service must "clear both sides": the sound recording (the master, usually owned by a label) and the musical work (the song, owned by songwriters and their publishers) ([Audiomack](https://guide.audiomack.com/getting-started/song-copyrights-explained)). The kind of service then decides how each is licensed.

- **Interactive (on-demand):** the listener picks the track and order — Spotify, Apple Music, Tidal, Deezer ([The MLC](https://blog.themlc.com/resources/what-is-an-interactive-stream-permanent-download-or-limited-download)). Needs voluntary, negotiated deals for masters.
- **Non-interactive (radio-like):** the listener has limited control over what plays and when ([The MLC](https://blog.themlc.com/mlc-feature/exploring-the-dynamics-of-interactive-and-non-interactive-music-streaming)). In the US, masters can be used under a statutory licence paid to SoundExchange, with no label negotiation.

| Service type | Recording (master) side | Composition (song) side |
| --- | --- | --- |
| On-demand streaming | Direct deals with each label, Merlin for indies, distributors | Mechanical + performance rights: US via MLC blanket licence + PROs (ASCAP, BMI…); EU via collecting societies / hubs |
| Non-interactive radio (US) | Statutory §112/114 licence via SoundExchange, fixed per-play rates | Performance licences from PROs |
| Downloads / store | Label or distributor deal | Mechanical licence per copy |
| Metadata / library app (no audio) | None for audio; platform API terms apply | None |

The last row matters most for True Library: an app that only organises a library and hands playback to the user's own Spotify or Apple Music account licenses no music at all. It lives or dies by platform API terms instead.

## Who you license from

A global on-demand service signs dozens of deals: the three majors, Merlin for indies, distributors, and a patchwork of song-rights bodies that differs by country. Because the majors hold most of the market, each one has an effective veto over any mainstream service ([Hypebot](https://www.hypebot.com/the-real-problem-with-music-streaming.md)).

| Counterparty | What they license | How the price is set |
| --- | --- | --- |
| Universal, Sony, Warner | Masters of their catalogues | Private negotiation: revenue share + minimum guarantees + advance ([CMU](https://archive.completemusicupdate.com/?p=129902)) |
| [Merlin](https://en.wikipedia.org/wiki/Merlin_Network) | Masters for thousands of indie labels and distributors (about 15% of the global recorded market) | Negotiated collectively; deals with Spotify, Apple, YouTube, Meta and ~40 others |
| [The MLC](https://www.musicbusinessworldwide.com/spotify-wins-audiobook-bundling-lawsuit-as-court-dismisses-legal-action-brought-by-the-mlc) (US) | Blanket compulsory mechanical licence for all US songs | Statutory: Phonorecords IV headline rate of 15.3% of US service revenue in 2026, rising to 15.35% in 2027 ([American Songwriter](https://americansongwriter.com/songwriters-will-get-paid-more-for-streaming-royalties-starting-today)) |
| ASCAP, BMI, SESAC, GMR (US PROs) | Public performance of songs | Negotiated, or rate court |
| [SoundExchange](https://www.soundexchange.com/wp-content/uploads/2025/12/2026-Commercial-Webcaster-Memo.pdf) (US) | Masters for non-interactive radio only | Statutory Web VI rates for 2026–2030; interim commercial rate $0.0025 per performance in 2026 |
| EU societies and hubs: ICE (PRS, STIM, GEMA), Mint (SUISA + SESAC), SACEM… | Multi-territory song rights (mechanical + performance) | Negotiated per hub; rights splits follow industry working-group rules ([DMN](https://www.digitalmusicnews.com/2019/07/26/towge-digital-royalty-group/)) |

The US sets song-side rates in five-year Copyright Royalty Board cycles. Phonorecords V (2028–2032) is being argued now, with services pointing to 30% growth in publishing revenue since 2022 ([MBW](https://www.musicbusinessworldwide.com/phono-v-streaming-rate-proposals-filed-with-us-copyright-royalty-board-as-dima-points-to-30-growth-in-publishing-revenues-since-2022/)). Europe has no compulsory licence, so a service negotiates with each hub and with the big publishers who license directly.

## Deal economics

Of each net subscription, roughly 30% stays with the service, 55% goes to the recording side and 15% to the song side ([GEMA/Goldmedia, Germany](https://www.GEMA.de/fileadmin/user_upload/dokumente/aktuelles/pressemitteilungen/2022/GEMA_Goldmedia_study_Music_streaming_in_Germany_key_findings.pdf)). Spotify describes its pool as about two-thirds of every music dollar ([Spotify](https://support.spotify.com/bd-bn/artists/article/track-monetization-eligibility/)).

| Slice of a €/$ subscription | Share | Who receives it |
| --- | --- | --- |
| Streaming service | ~30% | Pays for product, ops, marketing, margin |
| Recording side | ~52–55% | Labels / distributors, who then pay the artist under their contract |
| Song side | ~15% | Publishers, collecting societies, songwriters |

The artist's cut happens after the service pays. Artists signed to a major typically see 20–50% of what the label receives ([Hollywood Reporter / Billboard](https://www.hollywoodreporter.com/music/music-news/spotify-offers-managers-artists-advances-license-music-streaming-service-1117670/)); self-distributed artists keep most of the distributor's share.

**What a new service pays before revenue.** Label deals have three standard parts: a revenue share, minimum guarantees (per stream, per subscriber or in total), and an advance; start-ups may also be asked for equity ([CMU](https://archive.completemusicupdate.com/?p=129902)). Reported examples:

- CÜR Media paid the three majors a combined $8M in advances (2014) ([Digital Music News](https://www.digitalmusicnews.com/?p=72259)) and still never launched.
- An industry source cited $500K per major, about $2M total, "just to get a green light" (2010) ([Digital Music News](https://www.digitalmusicnews.com/2010/10/08/subscription-4/)).
- Spotify itself gave labels equity early on; they later sold it, and in April 2026 Universal sold half its remaining stake for $1.4B ([Dynamoi](https://dynamoi.com/news/2025-05-30-spotify-reveals-music-pro-delayslabels-still-missing-key-deals.html.md)).

Minimum guarantees are the real risk: a pre-revenue start-up that launches late still owes them ([RAIN News](https://rainnews.com/?p=15827)).

**Product design moves the money.** In 2024 Spotify reclassified Premium as a music-plus-audiobooks bundle, which cut the US mechanical rate it pays songwriters; a federal judge dismissed the MLC's lawsuit against this in January 2025 ([MBW](https://www.musicbusinessworldwide.com/spotify-wins-audiobook-bundling-lawsuit-as-court-dismisses-legal-action-brought-by-the-mlc)). Spotify now reports 98% of subscriptions as bundles, with 52% of revenue attributed to music ([Manatt](https://www.manatt.com/insights/insight/music-streaming-royalty-calculator)).

## How services pay artists

No major service pays a fixed rate per stream: each pools revenue and divides it, and what differs is who qualifies, how streams are weighted, and whose subscription funds whom. Per-stream figures below are averages paid to rights holders, before the label or distributor takes its cut.

| Service | Payout model | How it works | Avg. per stream |
| --- | --- | --- | --- |
| [Spotify](https://support.spotify.com/au/artists/article/track-monetization-eligibility/) | Pro-rata + eligibility floor | Separate pool per market (180+); a track's share of streams = its share of the pool. Since April 2024 a track needs 1,000 streams in 12 months plus a minimum of unique listeners to earn anything; the forfeited money is redistributed, pool size unchanged | $0.003–0.005 |
| [Deezer](https://www.musicbusinessworldwide.com/heres-exactly-spotifys-new-1000-annual-streams-royalty-policy-works123/) | Artist-centric (ACPS) | Pro-rata, but "professional" artists (1,000+ monthly streams from 500+ listeners) get a double boost; non-music noise is excluded. Covers 85% of partners and, since Jan 2025, SACEM publishing in France ([Deezer FY25](https://financialreports.eu/filings/deezer/earnings-release/2026/32995980/)) | $0.005–0.007 |
| [Apple Music](https://royaltyexchange.com/blog/how-music-streaming-platforms-calculate-payouts-per-stream-2025) | Pro-rata, paid-only | No free tier; Apple says the average is about one cent | ~$0.01 |
| [Tidal](https://soundcloud.com/topic/category/how-much-does-tidal-pay-per-stream) | Stream-share, paid-only | Announced "fan-centric" user-centric payouts in 2022 ([Billboard](https://www.billboard.com/?p=10140143)); rate not published | ~$0.013 (est.) |
| [Qobuz](https://positive-feedback.com/industry-news/qobuz-unveils-its-average-payout-per-stream-confirmed-by-a-leading-firm-a-first-in-the-music-streaming-industry/) | Paid-only, high ARPU | Only service with an audited, published average; ARPU $135.90 vs market $20.74 ([Qobuz 2025](https://community.qobuz.com/press-en/qobuz-delivers-457-revenue-growth-in-2025-in-a-paid-music-streaming-market-growing-at-88)) | $0.0187 |
| [SoundCloud](https://www.billboard.com/?p=9533266) | User-centric ("fan-powered") | Each listener's net subscription or ad revenue goes only to the artists they played. Since April 2021 for directly monetising indies; Warner joined later | n/a (depends on fan) |
| [Bandcamp](https://bandcamp.com/artists) | Direct-to-fan sales | Fans buy downloads, vinyl, merch; Bandcamp takes 15% digital / 10% physical, artist keeps ~82% on average after fees | n/a (per sale) |

**Pro-rata vs user-centric.** Pro-rata lets heavy listeners' tastes decide where light listeners' money goes, which critics say favours superstars. User-centric fixes that in principle, but a Deloitte study for France's CNM using Spotify and Deezer data found it would cut the top 10 artists' royalties by 17.2% while changing most other artists' income by only a few euros a year ([Music in Africa](https://www.musicinafrica.net/node/15052)). That is why the industry moved toward artist-centric weighting instead.

**Why paid-only pays more per stream.** Apple, Tidal and Qobuz have no free tier, so every stream is funded by a subscription; Spotify's ad tier and heavy usage dilute the per-stream average. Per-stream is a misleading metric: Spotify paid a record $10B to rights holders in 2024, and its 100,000th-ranked artist earned almost $6,000 that year ([Music Week](https://www.musicweek.com/public_html/index.php/digital/read/spotify-loud-clear-2025-report-breaks-down-its-10-billion-role-in-the-streaming-economy/091558)).

**What comes next: superfan tiers.** The industry's "Streaming 2.0" bet is charging engaged fans more. Spotify has signed Universal and Merlin for a paid AI remix and cover add-on, and partnered with Live Nation on early ticket access ([MBW](https://musicbusinessworldwide.com/merlin-signs-spotify-licensing-deal-for-ai-powered-fan-made-covers-and-remixes)). The rumoured ~$18 "Music Pro" tier had not launched in Western markets as of the latest reporting ([MBW](https://www.musicbusinessworldwide.com/spotify-to-reserve-concert-tickets-for-superfans-on-premium-tier/)).

## Paths for a new music app

There are five ways to put music in an app, and only the last needs no music licence. Cost and control rise together: the closer you get to owning playback, the more you pay up front and the more the majors decide your terms.

| Path | What you get | What it costs / requires | Who it suits |
| --- | --- | --- | --- |
| Full on-demand licence | Full catalogue, your own player, your own pricing | Direct deals with each major, Merlin and song-rights bodies per territory; advances, minimum guarantees, maybe equity; ~70% revenue out; DRM ([Fora Soft](https://www.forasoft.com/blog/article/music-streaming-app-development)) | Funded companies with a distribution edge (telco, hardware) |
| B2B catalogue provider | Licensed catalogue + streaming API, e.g. 7digital / MassiveMusic (100M+ tracks), Feed.fm | Pay per use, thinner margins, catalogue and territory limits ([7digital API](https://providers.apis.io/providers/7digital/)) | Fitness, games, brands, niche services |
| Non-interactive radio (US) | Station-style listening of almost any recording | SoundExchange statutory rates + PRO licences; no on-demand play, no picking the next track | Radio and discovery apps |
| Direct-to-fan / indie only | Music you license straight from artists or labels | Your own artist acquisition; small catalogue | Niche communities, Bandcamp-style stores |
| Build on top of existing services | Your UX over the user's Spotify / Apple Music account | No music licence; you live under platform API terms and rate limits | Library managers, discovery and analytics tools |

**The catch on the last path is now the platforms, not the labels.**

- **Spotify Web API:** since 15 May 2025, extended (public) access is limited to registered businesses with a launched service, 250,000 monthly active users and presence in key markets ([Spotify for Developers](https://developer.spotify.com/blog/2025-04-15-updating-the-criteria-for-web-api-extended-access)). Since February 2026, development mode allows only 5 test users and needs a Premium account ([TechCrunch](https://techcrunch.com/2026/02/06/spotify-changes-developer-mode-api-to-require-premium-accounts-limits-test-users/)).
- **Apple MusicKit:** lets apps search the catalogue and the user's library, edit playlists and play music for subscribers on Apple platforms, Android and the web ([Apple](https://developer.apple.com/musickit)). Review rules say it is for "simple music playback", and user data from it cannot be shared or used for ad targeting ([Apple forums](https://developer.apple.com/forums/thread/695402)). There is no published user threshold.

## What this means for True Library

Keep True Library a library layer over services people already pay for, and never touch audio rights. That matches the current plan (no own audio engine, Spotify remote control + Web Playback SDK) and costs nothing in licensing. The research changes two things: the real scaling limit is Spotify's API gate, and Apple Music is the obvious second source.

1. **Stay personal on Spotify for now.** Development Mode (5 users, owner on Premium) fits a personal app. Going public on Spotify alone needs 250K MAU first, which is unreachable from 5 users.
2. **Make the source pluggable, not just the player.** Put library import and IDs behind the same adapter idea as playback, so albums are stored as service-neutral records (artist, title, release, UPC/ISRC where available) with per-service links.
3. **Add Apple Music as the first second source.** MusicKit has no published user threshold and supports library access, playlists and playback for subscribers, so it is the route to more than 5 users. Check its "simple playback" and data-use rules against the bag and shelf features before building.
4. **Own the metadata, not the music.** A shelf of albums is just metadata plus a link. Open sources (MusicBrainz, Discogs) could fill gaps and make the library survive a service switch, which suits the "collection" metaphor.
5. **An artist-support angle is possible without licensing.** Linking each shelved album to Bandcamp or the artist's store would let the app nudge fans toward direct purchases (about 82% to the artist) rather than streams. Worth noting as a later differentiator, not MVP.

**Open questions**

- [ ] Does any shelf, bag or format visual conflict with MusicKit's review rules?
- [ ] Should albums be keyed by UPC so the same record matches across Spotify and Apple Music?
- [ ] Is a public launch ever a goal, or does True Library stay a personal tool?
