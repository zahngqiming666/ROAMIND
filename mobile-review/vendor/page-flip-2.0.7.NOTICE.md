# StPageFlip 2.0.7

Upstream: https://github.com/Nodlik/StPageFlip

Package: https://registry.npmjs.org/page-flip/-/page-flip-2.0.7.tgz

License: MIT, Copyright (c) 2020 Nodlik. Full text is retained in the JavaScript header and adjacent license file.

The downloaded tarball was checked against the npm registry SHA-512 integrity. Its SHA-256 is `871f33a759f927f83e92556beeebfe264aa78c2ccb2686092c1d43a19f5a0cf2`.

Unmodified browser bundle SHA-256: `bbaca0bbef57a22bb66a3fc69d67baf9a17fb9a9c89ec9ed35e2b91abe4bd1e7`.

Local lifecycle changes only: Render.start retains its animation-frame handle; Render.stop cancels it without committing an in-progress flip; PageFlip.destroy invokes stop; two deferred initialization callbacks do nothing after destruction. Geometry, soft-page clipping, shadow calculations and page rendering are unmodified. This prevents background render loops and late initialization after leaving a reader. The adapter controls input and cancellation separately.

No runtime network dependency or remote CDN is used.
