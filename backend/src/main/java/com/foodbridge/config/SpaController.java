package com.foodbridge.config;

import org.springframework.stereotype.Controller;
import org.springframework.web.bind.annotation.GetMapping;

@Controller
public class SpaController {

    @GetMapping(value = {"/", "/dashboard", "/login", "/register"})
    public String forwardRoot() {
        return "forward:/index.html";
    }
}
