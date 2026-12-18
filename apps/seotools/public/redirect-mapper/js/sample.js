// Sample lists for "Try it with sample lists": a made-up roofing company moving from an old
// WordPress site to a rebuilt one on the same domain. The .example domain is reserved for
// examples, so none of these URLs point at a real business.
const OLD = `/
/about-us/
/our-team/
/contact.html
/services/
/services/roof-repair/
/services/roof-replacement/
/services/gutter-cleaning/
/services/gutter-guards/
/services/skylight-installation/
/services/commercial-flat-roofing/
/servics/metal-roofing/
/Storm-Damage/
/hail-damage-inspection/
/insurance-claims-help/
/financing-options/
/reviews/
/gallery/
/areas-we-serve/colorado-springs/
/areas-we-serve/monument/
/areas-we-serve/fountain/
/2019/05/how-to-spot-hail-damage/
/2019/08/signs-you-need-a-new-roof/
/2020/03/asphalt-vs-metal-roofing-cost/
/2021/06/how-long-does-a-roof-last/
/2021/10/ice-dams-and-how-to-prevent-them/
/2022/04/choosing-gutter-guards/
/blog/page/2/
/category/news/
/tag/hail/
/?page_id=42
/?p=318
/careers/
/privacy-policy/
/free-estimate/`;

const NEW = `/
/about/
/about/team/
/contact/
/roofing/
/roofing/repair/
/roofing/replacement/
/roofing/metal-roofs/
/roofing/commercial-flat-roofs/
/roofing/skylights/
/gutters/
/gutters/cleaning/
/gutters/guards/
/storm-damage/
/storm-damage/hail-inspection/
/storm-damage/insurance-claims/
/financing/
/reviews/
/projects/
/service-areas/colorado-springs/
/service-areas/monument/
/service-areas/fountain/
/service-areas/falcon/
/blog/
/blog/spotting-hail-damage/
/blog/signs-you-need-a-new-roof/
/blog/metal-vs-asphalt-roof-cost/
/blog/how-long-does-a-roof-last/
/blog/preventing-ice-dams/
/privacy/
/estimate/
/careers/`;

const host = 'https://www.peakroofing.example';
export const SAMPLE_OLD = OLD.split('\n').map((p) => host + p).join('\n');
export const SAMPLE_NEW = NEW.split('\n').map((p) => host + p).join('\n');
