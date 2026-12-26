# TECHNOVA Netlify Store
A starter electronics storefront with an admin dashboard and persistent product storage using Netlify Blobs. No Supabase account is needed.

Deploy from a GitHub repository to Netlify. Set `ADMIN_PASSWORD` and `SESSION_SECRET` as private Netlify environment variables, then redeploy. See `UPLOAD_GUIDE.txt` for the exact steps.

Features: public product catalogue, search, UGX prices, WhatsApp enquiry links, admin login, add/edit/delete products, publish/hide products, product image upload.

Limitations: no payment processing, delivery calculator, automatic supplier ordering, or customer order management yet. Verify supplier stock, final Uganda shipping costs and delivery times before accepting payment. Never commit secrets to GitHub.
