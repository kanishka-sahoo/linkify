package main

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"github.com/hashicorp/terraform-plugin-sdk/v2/diag"
	"github.com/hashicorp/terraform-plugin-sdk/v2/helper/schema"
	"github.com/hashicorp/terraform-plugin-sdk/v2/plugin"
	"net/http"
	"net/url"
	"strings"
	"time"
)

type client struct{ endpoint, key string }
type fields = map[string]interface{}

func (c client) call(ctx context.Context, action string, body fields) (fields, error) {
	body["action"] = action
	data, err := json.Marshal(body)
	if err != nil {
		return nil, err
	}
	req, err := http.NewRequestWithContext(ctx, "POST", c.endpoint, bytes.NewReader(data))
	if err != nil {
		return nil, err
	}
	req.Header.Set("Authorization", "Bearer "+c.key)
	req.Header.Set("Content-Type", "application/json")
	httpClient := http.Client{Timeout: 30 * time.Second, CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse }}
	res, err := httpClient.Do(req)
	if err != nil {
		return nil, err
	}
	defer res.Body.Close()
	var out fields
	if err = json.NewDecoder(res.Body).Decode(&out); err != nil {
		return nil, err
	}
	if res.StatusCode != 200 {
		return nil, fmt.Errorf("Linkify %d: %v", res.StatusCode, out["error"])
	}
	return out, nil
}
func read(ctx context.Context, d *schema.ResourceData, m interface{}) diag.Diagnostics {
	env, name, ok := strings.Cut(d.Id(), "/")
	if !ok {
		return diag.Errorf("Import environment/name")
	}
	link, err := m.(client).call(ctx, "managed", fields{"key": d.Id()})
	if err != nil {
		return diag.FromErr(err)
	}
	rules, _ := json.Marshal(link["rules"])
	for k, v := range (fields{"name": name, "environment": env, "url": link["url"], "title": link["title"], "code": link["code"], "rules": string(rules), "expires_at": link["expiresAt"], "revision": int(link["revision"].(float64)), "retired": link["status"] == "paused"}) {
		if err := d.Set(k, v); err != nil {
			return diag.FromErr(err)
		}
	}
	return nil
}
func publish(retire bool) schema.CreateContextFunc {
	return func(ctx context.Context, d *schema.ResourceData, m interface{}) diag.Diagnostics {
		c := m.(client)
		env := d.Get("environment").(string)
		name := d.Get("name").(string)
		var rules []fields
		if err := json.Unmarshal([]byte(d.Get("rules").(string)), &rules); err != nil {
			return diag.FromErr(err)
		}
		item := fields{"code": d.Get("code"), "url": d.Get("url"), "rules": rules, "retire": retire || d.Get("retired").(bool)}
		if v, ok := d.GetOk("title"); ok {
			item["title"] = v
		}
		if v, ok := d.GetOk("expires_at"); ok {
			item["expiresAt"] = v
		}
		manifest, _ := json.Marshal(fields{"version": 1, "links": fields{name: item}})
		result, err := c.call(ctx, "plan", fields{"environment": env, "manifest": string(manifest), "reason": "Terraform", "expected": fmt.Sprint(d.Get("revision"))})
		if err != nil {
			return diag.FromErr(err)
		}
		if id, ok := result["id"].(string); ok {
			if _, err = c.call(ctx, "apply", fields{"id": id}); err != nil {
				return diag.Errorf("Review draft %s in Operations: %s", id, err)
			}
		}
		if retire {
			d.SetId("")
			return nil
		}
		d.SetId(env + "/" + name)
		return read(ctx, d, m)
	}
}
func provider() *schema.Provider {
	return &schema.Provider{
		Schema: map[string]*schema.Schema{
			"url": {Type: schema.TypeString, Required: true, DefaultFunc: schema.EnvDefaultFunc("LINKIFY_URL", nil)},
			"key": {Type: schema.TypeString, Required: true, Sensitive: true, DefaultFunc: schema.EnvDefaultFunc("LINKIFY_KEY", nil)}},
		ConfigureContextFunc: func(ctx context.Context, d *schema.ResourceData) (interface{}, diag.Diagnostics) {
			u, err := url.Parse(d.Get("url").(string))
			if err != nil || u.Host == "" || u.User != nil || (u.Scheme != "https" && u.Hostname() != "localhost" && u.Hostname() != "127.0.0.1") {
				return nil, diag.Errorf("Set HTTPS Linkify URL")
			}
			return client{u.Scheme + "://" + u.Host + "/api/operations", d.Get("key").(string)}, nil
		},
		ResourcesMap: map[string]*schema.Resource{"linkify_link": {
			CreateContext: publish(false), UpdateContext: schema.UpdateContextFunc(publish(false)), DeleteContext: schema.DeleteContextFunc(publish(true)), ReadContext: read,
			Importer: &schema.ResourceImporter{StateContext: schema.ImportStatePassthroughContext},
			Schema: map[string]*schema.Schema{
				"name":        {Type: schema.TypeString, Required: true, ForceNew: true},
				"environment": {Type: schema.TypeString, Optional: true, Default: "production", ForceNew: true},
				"code":        {Type: schema.TypeString, Required: true, ForceNew: true},
				"url":         {Type: schema.TypeString, Required: true, Sensitive: true},
				"rules":       {Type: schema.TypeString, Optional: true, Default: "[]", Sensitive: true},
				"title":       {Type: schema.TypeString, Optional: true},
				"expires_at":  {Type: schema.TypeString, Optional: true},
				"retired":     {Type: schema.TypeBool, Optional: true, Default: false},
				"revision":    {Type: schema.TypeInt, Computed: true},
			}}}}
}
func main() { plugin.Serve(&plugin.ServeOpts{ProviderFunc: provider}) }
